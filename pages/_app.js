// 字体随网站打包（国内访问不了 Google Fonts）
import "@fontsource/zcool-kuaile/index.css";
import '../styles/globals.css'
import '../styles/terminal.css'
import '../styles/drive.css'
import '../styles/cover.css'

function MyApp({ Component, pageProps }) {
  return <Component {...pageProps} />
}

export default MyApp
