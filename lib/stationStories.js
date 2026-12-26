// 每一站的站台壁画和“站名小故事”
//
// 合肥地铁站名的规矩（合肥轨道交通站名方案，1、2 号线起沿用）：
//   1. 两条以上线路交汇的站，不用路名，用“点”上的老地名（例如宿州路口的站叫“四牌楼”）；
//   2. 多用有历史的老地名（三孝口、三里庵、五里墩……），保留城市记忆；
//   3. 不用企业、机关等会变的名字，不接受花钱冠名；
//   4. 其他站多用路名、公园、大学、医院、场馆等大家熟悉的地标。
// 所以合肥站名大致分几类：老地名（郢、岗、冲、圩、埠、集、塘……）、按离城里程起的名
// （一里井、三里街、五里墩、十里庙、二十埠……）、地标场馆、路名（很多路用安徽的市县、
// 名山大河起名）、湖和公园。
//
// 故事来源：合肥轨道交通站名方案报道、《合肥市地名录》、合肥地方志与地名文化文章。
// 查得到典故的写典故（传说会写明“传说”）；查不到确切由来的，只讲地名用字的意思和这里现在的样子，不编故事。
//
// 每一行：[站名, 主画面, 画面设定, 配景, 小故事]
//   主画面：components/stationArt.js 里的画法，“画法:样式”
//   画面设定：时间 da 清晨 / mo 上午 / no 中午 / go 傍晚金光 / du 黄昏 / ni 夜晚；
//             季节 sp 春 / su 夏 / au 秋 / wi 冬；远景 hills 小山 / mts 大山 / city 城市 / old 老城 / water 水面 / fields 田野 / none
//   配景：站台墙两边重复出现的小东西，逗号分开

const ROWS = [
  // ---------- 1 号线 ----------
  ["张洼", "pond:reeds", "mo su fields", "reeds,ducks", "“洼”是低洼、容易积水的地方。张洼是老村名，以前这里是一片水洼和芦苇。"],
  ["兴华苑", "residential:garden", "mo sp city", "trees,kids", "“苑”是有花园的住宅小区。“兴华”寓意振兴中华。"],
  ["瑶海公园", "lake:park", "no su city", "trees,boats", "瑶海区的大公园，有湖、草坪和游船，周末很多小朋友来玩。"],
  ["合肥火车站", "railStation", "mo au city", "trees,people", "合肥火车站：坐火车从这里出发，去全国各地。"],
  ["长淮", "river:huai", "go au fields", "boats,reeds", "“长淮”是淮河的老称呼。淮河是安徽的大河，把安徽分成淮北和淮南。"],
  ["明光路", "oldStreet:road", "mo sp old", "trees,people", "这条路以安徽的明光市命名。合肥很多路用安徽的市、县起名。"],
  ["大东门", "cityGate", "go au old", "willows,people", "老合肥城的东大门。以前进城要过护城河、穿过高高的城门。"],
  ["包公园", "baoTemple", "no su old", "lotus,willows", "纪念北宋清官包拯（包公）的公园。传说包河里的藕切开没有丝，像包公一样“无私”。"],
  ["合工大南区", "campus:hfut", "mo au city", "trees,kids", "合肥工业大学的南校区，大学生在这里学习造房子、造机器。"],
  ["朱岗", "memorial", "go au hills", "pines,flags", "“岗”是高起的土坡。朱岗是老地名，抗日战争时期的朱岗之战就发生在这里。"],
  ["秋浦河路", "river:qiupu", "go au mts", "maples,boats", "秋浦河在安徽池州，唐代诗人李白在那里写过《秋浦歌》。"],
  ["葛大店", "inn:店", "no sp fields", "trees,carts", "合肥带“店”字的地名，多来自古时路边的客店、商铺，商人在这里歇脚做买卖。"],
  ["望湖城", "residential:lake", "go su water", "reeds,kids", "名字的意思是“望得见湖的城”。往南就是巢湖方向。"],
  ["合肥南站", "hsr:south", "no sp city", "trees,people", "合肥最大的高铁站，坐高铁可以去北京、上海、广州。"],
  ["南站南广场", "hsr:plaza", "du su city", "fountain,people", "合肥南站南边的大广场，出站就能看到一排排高铁。"],
  ["骆岗", "airport", "mo sp fields", "grass,kites", "这里原来是合肥骆岗机场，飞机搬走以后，改成了很大的骆岗公园。"],
  ["高王", "village:rural", "mo su fields", "haystacks,chickens", "高王是老村名。合肥很多村子用住在这里的人家的姓氏起名。"],
  ["滨湖会展中心", "expo", "no su city", "flags,people", "合肥举办大型展览的地方，汽车展、科技展都在这里。"],
  ["紫庐", "residential:purple", "du sp city", "magnolia,kids", "“庐”取自合肥的古称“庐州”。"],
  ["塘西河公园", "lake:river", "go sp city", "willows,bikes", "塘西河从这里流向巢湖，河两岸修成了长长的公园。"],
  ["金斗公园", "park:jindou", "mo au city", "ginkgo,kids", "“金斗”是合肥的古称。传说唐代合肥城的位置对着天上的星斗，所以叫金斗城。"],
  ["云谷路", "skyline:cloud", "da su city", "clouds,trees", "“云谷”是云雾缭绕的山谷，滨湖新区的路名很有诗意。"],
  ["万达城", "amusement", "ni su city", "lights,kids", "这里有很大的游乐园，摩天轮、过山车、海洋馆都有。"],
  ["万年埠", "inn:埠", "mo au water", "boats,reeds", "“埠”是古时的驿站或码头。“万年”寓意长长久久。"],
  ["丙子铺", "inn:铺", "du wi fields", "horses,trees", "“铺”是古代官道上传递公文的驿铺，送信的人在这里换马歇脚。“丙子”是天干地支里的名字。"],
  ["九联圩", "polder:nine", "mo su fields", "waterwheel,egrets", "“圩”是用堤坝围起来的田，防止大水淹庄稼。九联圩，像是很多块圩田连在一起。"],

  // ---------- 2 号线 ----------
  ["南岗", "ridge:south", "mo sp hills", "rapeseed,trees", "“岗”是高起的土坡。南岗在合肥西边，以前是一片岗地。"],
  ["桂庄", "village:osmanthus", "go au hills", "osmanthus,chickens", "“庄”就是村庄。秋天桂花开了，整个村子都是香的。"],
  ["汽车西站", "busStation", "mo su city", "trees,people", "合肥的长途汽车站，坐大巴可以去安徽各地。"],
  ["振兴路", "hitech:factory", "no au city", "trees,trucks", "“振兴”是让家乡兴旺发达的意思。这一带是合肥的高新区，有很多工厂和公司。"],
  ["蜀山西", "mountain:shushanWest", "du au hills", "pines,birds", "大蜀山的西边。傍晚太阳从山后落下去。"],
  ["大蜀山", "mountain:shushan", "mo sp hills", "pines,hikers", "合肥城里最高的山，是一座很古老的火山，现在是森林公园。"],
  ["天柱路", "peak:tianzhu", "mo au mts", "pines,clouds", "天柱山是安徽的名山。合肥高新区很多路用安徽名山起名。"],
  ["科学大道", "sciLab:avenue", "no su city", "trees,robots", "通往合肥科学城的大道，两边是研究所和科技公司。"],
  ["十里庙", "temple:shrine", "go au fields", "ginkgo,people", "离合肥老城大约十里，以前路边有座小庙，所以叫十里庙。"],
  ["西七里塘", "pond:west", "mo su old", "willows,ducks", "离老城大约七里的一片大水塘，在城的西边。"],
  ["五里墩", "mound", "go au old", "trees,horses", "离合肥老城的西平门五华里，自古就是重要的交通要道。"],
  ["三里庵", "temple:nunnery", "mo sp old", "bamboo,people", "离老城大约三里，以前这里有座小庵堂。“庵”是小寺庙。"],
  ["安农大", "farm:tea", "mo sp hills", "tea,butterflies", "安徽农业大学，校园里有茶园和试验田，这里的茶学很有名。"],
  ["三孝口", "paifang:sanxiao", "du au old", "lanterns,people", "传说明代张家三兄弟孝敬母亲，家里失火时守着母亲的棺木不肯走。人们为了纪念他们，把这里叫三孝口。"],
  ["四牌楼", "tower:sipailou", "ni wi old", "lanterns,people", "明代这里有座两层木楼，楼上供奉魁星，楼下四面有门，人从门下走过，所以叫四牌楼。"],
  ["大东门·2", "cityGate", "go au old", "willows,people", ""],
  ["三里街", "oldStreet:sanli", "go sp old", "lanterns,people", "离老城东门大约三里的一条老街。合肥很多地名按离城的里程起名。"],
  ["东五里井", "well:east", "mo su old", "willows,people", "城东五里路边的一口老井，过路人在这里打水解渴。"],
  ["东七里", "oldStreet:road", "no au old", "trees,carts", "离城东大约七里。古人出城赶路，用“里”来记路程。"],
  ["漕冲", "valley:cao", "mo sp hills", "rapeseed,boats", "“冲”是两座小山中间的平地。“漕”是古时用船运粮食。"],
  ["东二十埠", "inn:二十里铺", "go au fields", "horses,trees", "旧称“二十里铺”，离城二十里，是古驿道上的铺站，后来叫成了二十埠。"],
  ["龙岗", "dragon:cloud", "du su hills", "clouds,pines", "旧称“斩龙岗”。传说明朝的刘伯温在这里斩了一条龙。"],
  ["王岗", "ridge:wang", "go su hills", "trees,cows", "“岗”是高起的土坡，王岗是老村名，以前是一片岗地。"],
  ["三十埠", "inn:三十里铺", "no su fields", "carts,trees", "旧称“三十里铺”，离城三十里，古时送信的人在这里换马。"],
  ["三十埠东", "fields:rice", "go au fields", "haystacks,egrets", "三十埠的东边，往东就是肥东县的田野。"],
  ["祥和", "residential:xianghe", "mo sp city", "trees,kids", "“祥和”就是吉祥、和睦。"],
  ["桂王", "village:orchard", "no au hills", "orchard,chickens", "桂王是肥东县的老村名。"],
  ["对河", "riverBend:duihe", "mo su fields", "boats,reeds", "“对河”就是“河的对岸”。"],
  ["店埠河", "stoneBridge:tongji", "go sp water", "willows,boats", "店埠：传说东周时唐、杨两家在这里开店，叫“店铺”，后来人多了改叫“店埠”。河上有明代修的通济桥。"],
  ["排头", "riverBend:raft", "du su water", "reeds,boats", "肥东县店埠镇一带的老地名。"],
  ["肥东站", "railStation:feidong", "mo sp fields", "trees,people", "肥东县的火车站。"],
  ["和睦湖", "lake:hemu", "go sp hills", "willows,boats", "“和睦”就是大家和和气气、相亲相爱。"],
  ["马桥", "stoneBridge:horse", "mo au fields", "horses,willows", "带“桥”字的地名，大多是因为附近有座老桥。"],
  ["南沙河", "riverBend:sand", "go su fields", "reeds,egrets", "一条从肥东流过的小河，河边有沙滩。"],
  ["撮镇", "dragon:lantern", "ni wi old", "lanterns,people", "撮镇是有名的“龙灯之乡”，过年过节要舞龙灯。"],

  // ---------- 3 号线 ----------
  ["省儿童医院新区", "hospital:kids", "mo sp city", "balloons,trees", "安徽省儿童医院，专门给小朋友看病的医院。"],
  ["乐平", "village:leping", "mo sp fields", "rapeseed,kids", "“乐平”寓意快乐、太平。"],
  ["芮祠", "ancestral", "go au fields", "ginkgo,people", "“祠”是祠堂，一个家族祭祀祖先的地方。“芮”是一个姓。"],
  ["四十埠", "inn:四十里铺", "mo wi fields", "horses,trees", "和二十埠、三十埠一样，是按离城的里程起的名字，古时是驿道上的铺站。"],
  ["李湾", "riverBend:li", "da su fields", "reeds,ducks", "“湾”是河流转弯的地方。李湾是老村名。"],
  ["凉亭", "pavilion", "no su hills", "trees,people", "古时路边给行人歇脚、乘凉的亭子。"],
  ["安医一附院南区", "hospital:south", "mo au city", "trees,ambulance", "安徽医科大学第一附属医院的南区，合肥很大的医院。"],
  ["幸福坝", "dam", "go su fields", "willows,egrets", "“坝”是拦水的堤坝。“幸福”寄托了大家对好日子的期盼。"],
  ["安大磬苑校区", "campus:ahu", "mo sp city", "trees,kids", "安徽大学的磬苑校区。“磬”是古代用石头做的乐器。"],
  ["工大翡翠湖校区", "campus:jade", "go su water", "willows,kids", "合肥工业大学的翡翠湖校区，校园旁边就是绿宝石一样的翡翠湖。"],
  ["大学城北", "campus:city", "no su city", "trees,bikes", "这一带有好几所大学，叫大学城。"],
  ["繁华大道", "skyline:avenue", "ni su city", "lights,cars", "经开区的一条大道，名字寓意繁荣兴旺。"],
  ["安医大二附院", "hospital:second", "go sp city", "trees,ambulance", "安徽医科大学第二附属医院。"],
  ["省博物院", "museum", "mo au city", "ding,people", "安徽博物院，里面有青铜器、徽州老房子和很多文物。"],
  ["图书馆", "library", "no sp city", "books,kids", "合肥市图书馆，书的海洋。站里的装饰也是书本主题。"],
  ["合肥大剧院", "theater", "du su water", "notes,people", "天鹅湖边的合肥大剧院，可以看歌剧、听音乐会。"],
  ["市政务中心", "govTower:city", "no su water", "flags,trees", "合肥市政务中心，大家来这里办事。旁边就是天鹅湖。"],
  ["洪岗", "ridge:hong", "mo au hills", "trees,cows", "“岗”是高起的土坡，洪岗是老地名。"],
  ["国防科技大学", "campus:defense", "mo su city", "flags,trees", "国防科技大学的合肥校区。"],
  ["西七里塘·3", "pond:west", "mo su old", "willows,ducks", ""],
  ["南新庄", "village:new", "no sp fields", "rapeseed,chickens", "“庄”就是村庄，“新庄”是后来新建的村子。"],
  ["合肥西站", "railStation:west", "go au city", "trees,people", "合肥的老火车西站。"],
  ["杏花村", "blossom:apricot", "mo sp old", "apricot,people", "以杏花闻名的老地名，旁边就是杏花公园。"],
  ["四泉桥", "stoneBridge:spring", "mo su old", "willows,kids", "名字的意思：四眼泉水旁边的一座桥。"],
  ["郑河", "riverBend:zheng", "no au fields", "reeds,boats", "带“河”字的地名，说明以前这里有条小河。"],
  ["海棠", "blossom:crabapple", "mo sp city", "crabapple,kids", "海棠是春天开粉红色花的树，这一带的路叫海棠路。"],
  ["一里井", "well", "da su old", "willows,people", "旧时这里有一口井，离城大约一里，所以叫一里井。"],
  ["淮南路", "river:huainan", "no au fields", "tofu,boats", "这条路以安徽淮南市命名。淮南是豆腐的故乡。"],
  ["鸭林冲", "pond:duck", "mo su hills", "ducks,trees", "以前村里养鸭的人很多，村子又在低洼的树林边，所以叫鸭林冲。"],
  ["合肥火车站·3", "railStation", "mo au city", "trees,people", ""],
  ["竹丝滩", "bamboo:shoal", "mo su water", "bamboo,ducks", "“滩”是河边的沙地。“竹丝”是细细的竹子。"],
  ["方庙", "temple:fang", "go wi old", "pines,people", "带“庙”字的地名，说明以前附近有座庙。"],
  ["窦桥湾", "stoneBridge:dou", "go su water", "willows,boats", "“桥”和“湾”：一座老桥、一处河湾。窦是一个姓。"],
  ["新海大道", "skyline:xinhai", "mo su city", "trees,cars", "新站高新区的一条大道。"],
  ["勤劳村", "village:hard", "no su fields", "haystacks,cows", "“勤劳”是勤快、肯干活。这个名字寄托了勤劳致富的愿望。"],
  ["文浍苑", "residential:wenhui", "go au city", "ginkgo,kids", "“苑”是带花园的住宅小区。"],
  ["幼儿师范", "kindergarten", "no sp city", "balloons,kids", "合肥幼儿师范高等专科学校，培养幼儿园老师的学校。"],
  ["职教城", "workshop", "mo su city", "gears,trees", "职业教育城，学生在这里学开机器、修汽车、做手艺。"],
  ["职教城东", "workshop:east", "go au city", "gears,bikes", "职教城的东边。"],
  ["相城路", "oldStreet:xiang", "go au old", "lanterns,people", "“相城”是淮北市的古称。这条路用淮北的老名字起名。"],

  // ---------- 4 号线 ----------
  ["综保区", "port", "mo su water", "containers,trucks", "综合保税区：外国运来的货物在这里存放、加工。"],
  ["安医一附院北区", "hospital:north", "no sp city", "trees,ambulance", "安徽医科大学第一附属医院的北区。"],
  ["陶冲湖东", "lake:taochong", "mo sp hills", "willows,ducks", "陶冲湖的东边。“冲”是小山中间的平地。"],
  ["十里村", "village:shili", "go au fields", "haystacks,chickens", "离城大约十里的村子。"],
  ["新海公园", "park:xinhai", "mo su city", "trees,kids", "新站区的公园。"],
  ["方庙·4", "temple:fang", "go wi old", "pines,people", ""],
  ["站塘", "pond:station", "no su fields", "reeds,horses", "“站”是古时的驿站，“塘”是水塘。"],
  ["东七里·4", "oldStreet:road", "no au old", "trees,carts", ""],
  ["唐桥", "stoneBridge:tang", "mo sp fields", "willows,boats", "带“桥”字的地名，说明以前这里有座老桥。"],
  ["五里庙", "temple:wuli", "du au old", "ginkgo,people", "离城大约五里，以前路边有座庙。"],
  ["尧渡河路", "riverBend:yaodu", "mo su fields", "reeds,boats", "这条路以一条名叫尧渡河的河流命名。"],
  ["工经学院", "campus:econ", "no sp city", "trees,bikes", "安徽工业经济职业技术学院。"],
  ["葛大店南", "inn:客栈", "go au fields", "trees,carts", "葛大店的南边。“店”字地名多来自古时路边的客店。"],
  ["望湖城南", "residential:lake", "mo sp water", "trees,kids", "望湖城的南边。"],
  ["合肥南站·4", "hsr:south", "no sp city", "trees,people", ""],
  ["淝南", "river:fei", "go su city", "boats,willows", "南淝河的南边。南淝河穿过合肥城，是合肥的“母亲河”。"],
  ["竹西", "bamboo:west", "da sp fields", "bamboo,birds", "竹林的西边。"],
  ["薛河", "riverBend:xue", "go au fields", "reeds,egrets", "带“河”字的地名，说明以前这里有条小河。"],
  ["南屏路", "village:hui", "mo sp mts", "huihouses,willows", "南屏是黄山脚下黟县的古村落，有很多白墙黑瓦的徽派老房子。"],
  ["姚公庙", "temple:yaogong", "no au old", "pines,people", "带“庙”字的地名，说明以前附近有座庙。"],
  ["天鹅湖东", "swanLake:east", "da su city", "swans,willows", "天鹅湖的东边，清晨的湖面最安静。"],
  ["天鹅湖", "swanLake", "go su city", "swans,boats", "政务区的天鹅湖，冬天常有天鹅、野鸭来过冬。"],
  ["图书馆·4", "library", "no sp city", "books,kids", ""],
  ["柳树塘", "willowPond", "mo sp old", "willows,ducks", "长满柳树的水塘。"],
  ["金桂", "blossom:osmanthus", "go au city", "osmanthus,kids", "金桂是秋天开金黄色小花的桂花树，特别香。"],
  ["玉兰大道", "blossom:magnolia", "mo sp city", "magnolia,bikes", "玉兰花开在早春，白白的像玉一样。"],
  ["北雁湖", "lake:geese", "go au water", "geese,reeds", "秋天大雁往南飞，湖面上常常能看到大雁。"],
  ["复兴集", "market:fuxing", "mo au fields", "stalls,people", "“集”是赶集的集市。“复兴”是重新兴旺。"],
  ["长安集", "market:changan", "no wi fields", "stalls,lanterns", "“集”是赶集的地方，“长安”寓意长久平安。"],
  ["桃花潭", "blossom:peach", "mo sp water", "peach,boats", "桃花开满水潭边。李白有句诗：“桃花潭水深千尺”。"],
  ["金小郢", "village:ying", "go su fields", "haystacks,ducks", "“郢”是合肥人对村子的叫法，合肥带“郢”字的地名特别多。"],
  ["铜锣寨路", "fort", "du au hills", "flags,trees", "“寨”是有围墙保护的村子。古时敲铜锣报信、召集村民。"],
  ["魏庄", "village:wei", "mo wi fields", "snowtrees,chickens", "“庄”就是村庄。魏庄是肥西县的老村名。"],
  ["烧脉岗", "fireRidge", "du au hills", "trees,birds", "传说刘伯温在这里用火烧断了一条“龙脉”，所以叫烧脉岗。也有人说是长长的岗脉看上去像火烧一样。"],

  // ---------- 5 号线 ----------
  ["汲桥路", "well:bridge", "mo sp old", "willows,people", "“汲”是打水的意思：在桥边打水。"],
  ["六中菱湖校区", "school:liuzhong", "mo au water", "trees,kids", "合肥六中的菱湖校区，学校就在菱湖边。"],
  ["菱湖公园", "lake:caltrop", "no su old", "caltrop,boats", "名字来自湖里的菱角。夏天能看到小船在湖上采菱角。"],
  ["北五里井", "well:north", "go au old", "trees,people", "城北五里路边的老井。"],
  ["海棠·5", "blossom:crabapple", "mo sp city", "crabapple,kids", ""],
  ["白水坝", "dam:baishui", "mo su old", "willows,egrets", "以前这里有个白水湖，白水坝就是里湖和外湖之间的分水堤。"],
  ["杏花公园", "blossom:apricotPark", "no sp city", "apricot,boats", "合肥的老公园，春天杏花开得很漂亮。"],
  ["三孝口·5", "paifang:sanxiao", "du au old", "lanterns,people", ""],
  ["稻香楼", "daoxianglou", "go su old", "rice,willows", "清代合肥人龚鼎孠在这里建了稻香楼。楼旁边的护城河，合肥人叫它“楼河”。"],
  ["中国科大东区", "ustc", "mo au city", "ginkgo,kids", "中国科学技术大学的东校区，出了很多科学家。"],
  ["市第三医院", "hospital:third", "no su city", "trees,ambulance", "合肥市第三人民医院。"],
  ["休宁路", "village:xiuning", "mo au mts", "huihouses,trees", "这条路以黄山脚下的休宁县命名。休宁古时出过很多状元。"],
  ["凌大塘", "pond:big", "go su fields", "lotus,egrets", "一片很大的水塘。站里有“文脉桐城”主题的文化墙。"],
  ["望湖城西", "residential:lakeWest", "du su water", "reeds,kids", "望湖城的西边。"],
  ["合肥南站·5", "hsr:south", "no sp city", "trees,people", ""],
  ["盛大", "skyline:shengda", "go su city", "trees,cars", "“盛大”有繁荣兴旺的意思。"],
  ["包河苑", "lotusPond", "no su old", "lotus,willows", "包河边的小区。包河里种满荷花，夏天特别好看。"],
  ["义兴", "market:yixing", "mo sp fields", "stalls,people", "“义兴”寓意讲道义、生意兴旺。"],
  ["大连路", "sea", "no su water", "ships,gulls", "这条路以辽宁大连市命名，大连是海边的城市。"],
  ["花园大道", "park:garden", "mo sp city", "flowers,kids", "种满花的大道。"],
  ["黄河路", "river:yellow", "go au fields", "boats,reeds", "这条路以黄河命名。黄河是中国的第二大河。"],
  ["扬子江路", "river:yangtze", "no su mts", "ships,gulls", "扬子江就是长江，中国最长的河。"],
  ["义城", "residential:yicheng", "go sp city", "trees,kids", "“义城”寓意讲道义的城市。"],
  ["省行政中心东", "govTower:province", "mo su city", "flags,trees", "安徽省行政中心的东边。"],
  ["方兴湖", "lake:fangxing", "go su city", "boats,willows", "滨湖新区的湖，名字寓意“正在兴旺”。"],
  ["渡江纪念馆", "ferry", "mo sp water", "sails,flags", "渡江战役纪念馆：纪念1949年解放军坐着木船渡过长江。站里有“红心驿站”。"],
  ["沈湾", "riverBend:shen", "go au water", "reeds,boats", "“湾”是河湖弯曲的地方。沈湾是老村名。"],
  ["华山路", "peak:huashan", "go au mts", "pines,clouds", "这条路以西岳华山命名，华山以险峻出名。"],
  ["云谷路·5", "skyline:cloud", "da su city", "clouds,trees", ""],
  ["清水冲", "valley:clear", "mo su hills", "reeds,ducks", "“冲”是小山中间的平地，“清水”说明以前有清清的溪水。"],
  ["云川公园", "park:yunchuan", "mo sp water", "trees,kites", "滨湖新区的公园。“云川”是云和河流。"],
  ["滨湖竹园", "bamboo:grove", "go su water", "bamboo,people", "种满竹子的园子，旁边就是滨湖。"],
  ["贵阳路", "peak:guiyang", "mo su mts", "clouds,trees", "这条路以贵州贵阳市命名，贵阳四周都是青山。"],

  // ---------- 6 号线 ----------
  ["青龙岗", "dragon:qing", "mo sp hills", "pines,clouds", "“岗”是高起的土坡。青龙是古代神话里守护东方的神兽。"],
  ["合肥七中", "school:qizhong", "no sp city", "planes,kids", "合肥第七中学。站里的灯像一架架纸飞机，寓意“梦想起飞”。"],
  ["量子科学中心", "quantum", "ni su city", "atoms,trees", "合肥是“量子中心”，科学家在这里研究量子通信、量子计算机。"],
  ["科大先研院", "sciLab:ustc", "mo su city", "satellite,trees", "中国科学技术大学先进技术研究院，把科学发明变成产品的地方。"],
  ["北雁湖·6", "lake:geese", "go au water", "geese,reeds", ""],
  ["开福寺", "temple:kaifu", "du au old", "pines,people", "“寺”是寺庙。开福寺是这一带的老地名。"],
  ["梦城", "dream", "ni sp city", "stars,kids", "“梦城”：做梦的城市，让美梦成真。"],
  ["松荫桥", "pineBridge", "mo su hills", "pines,boats", "松树的树荫下有座小桥。"],
  ["洪岗·6", "ridge:hong", "mo au hills", "trees,cows", ""],
  ["陆军兵种大学", "campus:army", "no su city", "flags,trees", "陆军兵种大学，培养军官的大学。"],
  ["南七里", "oldStreet:nanqi", "go sp old", "trees,carts", "城南大约七里的地方。"],
  ["市第三医院·6", "hospital:third", "no su city", "trees,ambulance", ""],
  ["卫岗", "ridge:wei", "go au hills", "pines,flags", "“卫”是守卫，“岗”是高起的土坡。"],
  ["朱岗·6", "memorial", "go au hills", "pines,flags", ""],
  ["尧渡河路·6", "riverBend:yaodu", "mo su fields", "reeds,boats", ""],
  ["唐大楼", "village:tangdalou", "go su fields", "trees,chickens", "唐大楼是老地名。"],
  ["市儿童医院", "hospital:cityKids", "mo sp city", "balloons,trees", "合肥市儿童医院，给小朋友看病的医院。"],
  ["钢红", "hitech:steel", "du au city", "trucks,trees", "钢红是这一带的老地名。"],
  ["大兴集", "market:daxing", "go au fields", "stalls,lanterns", "“集”是赶集的集市。“大兴”寓意大大兴旺。"],
  ["伏龙", "dragon:fu", "mo su water", "clouds,boats", "“伏龙”是卧着的龙，古人用龙来比喻弯弯的岗地和河流。"],
  ["龙塘", "pond:dragon", "go su fields", "lotus,ducks", "“塘”是水塘。龙塘是肥西的老地名。"],

  // ---------- 7 号线 ----------
  ["翡翠公园", "lake:jade", "mo su city", "willows,boats", "翡翠湖边的公园，湖水绿得像翡翠。"],
  ["繁华大道·7", "skyline:avenue", "ni su city", "lights,cars", ""],
  ["徽园", "huiGarden", "mo sp mts", "huihouses,willows", "徽园里有安徽各个城市的特色园林和徽派老房子。"],
  ["明珠广场", "skyline:pearl", "ni su city", "lights,fountain", "经开区的大广场，晚上灯光像一颗明珠。"],
  ["天都路", "peak:tiandu", "da au mts", "pines,clouds", "天都峰是黄山最险的山峰之一。"],
  ["南艳湖北", "lake:nanyan", "du su water", "reeds,boats", "南艳湖的北边，傍晚的湖面红艳艳的。"],
  ["一六八中学", "school:168", "mo au city", "trees,kids", "合肥一六八中学。"],
  ["合肥大学", "campus:hfu", "no sp city", "trees,bikes", "合肥大学。"],
  ["南艳湖南", "lake:nanyanSouth", "go au water", "willows,boats", "南艳湖的南边。"],
  ["要素大市场", "skyline:market", "no su city", "trucks,trees", "安徽的公共资源交易中心，买卖土地、工程的大市场。"],
  ["滨湖医院", "hospital:binhu", "mo su water", "trees,ambulance", "安徽医科大学第一附属医院的滨湖院区。"],
  ["紫庐·7", "residential:purple", "du sp city", "magnolia,kids", ""],
  ["嵩山路", "peak:songshan", "no au mts", "pines,birds", "这条路以中岳嵩山命名，嵩山脚下有少林寺。"],
  ["省文化和非遗馆", "papercut", "ni wi city", "lanterns,people", "安徽省文化馆和非物质文化遗产馆：剪纸、黄梅戏、花鼓灯都能看到。"],

  // ===== 空中单轨线：都是真实的悬挂式单轨车站 =====
  ["武汉九峰山", "skyHills", "mo sp hills", "trees,hikers", "武汉的“光谷光子号”从九峰山出发。2023 年开通时，它是中国第一条开门营业的悬挂式单轨，车厢地板上还有透明的观景窗。"],
  ["武汉高新大道", "skyCity", "no su hills", "trees,people", "光谷是武汉的科技城，研究光纤和激光很有名。“光子”就是组成光的小颗粒。"],
  ["武汉龙泉山", "skyWood", "go au mts", "maples,birds", "光谷光子号的另一头。从九峰山到龙泉山大约 10.5 公里，一共 6 个站。"],
  ["千叶港", "portTower", "no su water", "gulls,people", "日本千叶的单轨从海港边出发。千叶单轨全长 15.2 公里，是世界上最长的悬挂式单轨。"],
  ["千叶公园", "skyLotus", "mo su hills", "lotus,willows", "这里种着“大贺莲”：科学家大贺一郎把两千多年前的古莲子种活了，现在每年夏天还会开花。"],
  ["千叶动物公园", "redPanda", "no sp hills", "bamboo,kids", "动物园里有一只叫“风太”的小熊猫，因为会用两只脚站得直直的，成了大明星。"],
  ["镰仓大船", "skyTown", "mo sp hills", "crabapple,people", "湘南单轨从大船站出发，1970 年开通，一路在小镇的屋顶和马路上空飞过。"],
  ["湘南片濑山", "fuji", "da wi hills", "pines,birds", "湘南单轨在山坡上高高低低地跑，还会钻隧道。天气特别好的时候，附近能望见富士山。"],
  ["湘南江之岛", "enoshima", "go su water", "gulls,people", "湘南单轨的终点。走一座长长的桥，就能到海上的小岛——江之岛，岛上有一座灯塔。"],
  ["多特蒙德大学", "hbahn", "no au hills", "ginkgo,bikes", "德国多特蒙德大学的 H-Bahn，1984 年开通，不用司机，自己挂在空中接送大学生上课。"],
  ["伍珀塔尔老市场", "tuffi", "mo su hills", "willows,ducks", "1950 年，小象“图菲”坐空中列车时受了惊，从车上跳进了河里，只受了一点点轻伤。"],
  ["伍珀塔尔中央车站", "schwebebahn", "go au hills", "trees,people", "伍珀塔尔的空中列车 1901 年就开通了，一百多岁啦！大部分路段都架在伍珀河的上空。"],
  ["伍珀塔尔动物园", "penguins", "no wi hills", "snowtrees,kids", "坐空中列车就能到动物园。这里的企鹅很有名。"],
  ["杜塞尔多夫机场", "skyAirport", "du su hills", "lights,people", "德国杜塞尔多夫机场的空中列车 2002 年开通，挂在空中，把旅客从火车站送到航站楼。"],
];

// 换乘站在不同线路上重复出现（写成“站名·线路号”），画面和故事都用第一次出现的那一行
const ART = {};
for (const [raw, hero, set, extras, story] of ROWS) {
  const name = raw.split("·")[0];
  if (ART[name]) continue;
  const [time, season, far] = set.split(" ");
  const [kind, variant = ""] = hero.split(":");
  ART[name] = { name, kind, variant, time, season, far, extras: extras.split(","), story };
}

// 万一以后加了新车站还没写：用名字里的字猜一个画面
const SUFFIX = [
  [/岗$/, "ridge", "“岗”是高起的土坡。"], [/冲$/, "valley", "“冲”是两座小山中间的平地。"],
  [/郢$/, "village", "“郢”是合肥人对村子的叫法。"], [/圩$/, "polder", "“圩”是用堤坝围起来的田。"],
  [/(埠|铺)$/, "inn", "“埠”“铺”是古时的驿站或码头。"], [/集$/, "market", "“集”是赶集的集市。"],
  [/塘$/, "pond", "“塘”是水塘。"], [/湾$/, "riverBend", "“湾”是河流转弯的地方。"],
  [/桥/, "stoneBridge", "带“桥”字的地名，说明附近有座老桥。"], [/湖/, "lake", ""], [/公园/, "park", ""],
];
export function stationArt(name) {
  if (ART[name]) return ART[name];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const times = ["mo", "no", "go", "du"], seasons = ["sp", "su", "au"];
  const hit = SUFFIX.find(([re]) => re.test(name));
  return {
    name, kind: hit ? hit[1] : "skyline", variant: "", time: times[h % 4], season: seasons[(h >> 3) % 3],
    far: hit ? "hills" : "city", extras: ["trees", "people"], story: hit ? hit[2] : "",
  };
}
export const ALL_ART = ART;
