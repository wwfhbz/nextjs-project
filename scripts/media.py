"""Optionally audit a local recording using ffprobe and ffmpeg. No upload."""
import argparse
import json
import pathlib
import re
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("recording", type=pathlib.Path)
parser.add_argument("--storyboard", type=pathlib.Path, help="JSON list of shots with start, end and optional note")
args = parser.parse_args()
path = str(args.recording.resolve(strict=True))

def run(*cmd):
    return subprocess.run(cmd, capture_output=True, check=True, text=True, timeout=120)

def probe(*flags):
    return json.loads(run("ffprobe", "-v", "error", "-protocol_whitelist", "file", *flags, "-of", "json", path).stdout)

streams = probe("-show_entries", "stream=codec_type,codec_name,width,height,sample_rate")["streams"]
video = any(s["codec_type"] == "video" for s in streams)
audio = any(s["codec_type"] == "audio" for s in streams)
report = {"streams": streams, "review": []}
if video:
    frames = probe("-select_streams", "v:0", "-show_entries", "frame=best_effort_timestamp_time")["frames"]
    times = [float(f["best_effort_timestamp_time"]) for f in frames if "best_effort_timestamp_time" in f]
    if len(times) < 2:
        raise SystemExit("Need at least two timestamped frames")
    report.update(frames=len(times), seconds=times[-1]-times[0],
                  gaps=[b for a,b in zip(times,times[1:]) if b-a>0.1])
if audio:
    # Silence detection only sees decoded samples. A recorder may omit packets
    # entirely between cues. Keep these gaps separate for manual review.
    packets = probe("-select_streams", "a:0", "-show_entries", "packet=pts_time,duration_time")["packets"]
    report["audio_gaps"] = []
    last_end = None
    unknown = 0
    for packet in packets:
        if not {"pts_time", "duration_time"} <= packet.keys():
            unknown += 1
            last_end = None
            continue
        start = float(packet["pts_time"])
        if last_end is not None and start - last_end > 0.1:
            report["audio_gaps"].append({"start": round(last_end, 4), "end": start})
        last_end = start + float(packet["duration_time"])
    report["audio_packets"] = len(packets)
    report["audio_timing_unknown"] = unknown
    if not packets:
        raise SystemExit("Audio track has no packets")
    log = run("ffmpeg", "-hide_banner", "-nostdin", "-protocol_whitelist", "file", "-i", path,
              "-map", "0:a:0", "-vn", "-af", "silencedetect=n=-50dB:d=1,volumedetect", "-f", "null", "-").stderr
    report["audio"] = re.findall(r"(?:mean_volume|max_volume|silence_start|silence_end): [^\n]+", log)
if args.storyboard:
    if not video:
        raise SystemExit("Storyboard needs a video track")
    last = 0
    for shot in json.loads(args.storyboard.read_text(encoding="utf-8")):
        start, end = shot["start"], shot["end"]
        if not 0 <= start < end <= report["seconds"] + 0.1:
            raise SystemExit("Invalid shot time")
        if abs(start-last) > 0.04:
            report["review"].append({"cut":start, "gap_or_overlap":start-last})
        last = end
    if abs(last-report["seconds"]) > 0.1:
        report["review"].append({"uncovered_after":last})
print(json.dumps(report,ensure_ascii=False,indent=2))
if not video or not audio:
    raise SystemExit("Missing video or audio track")
