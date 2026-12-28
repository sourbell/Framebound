// Criterion Collection New Releases and Preorder Now, checked 2026-12-26.
// Years for numbered sets refer to the oldest main feature.
const releases = [
  [1338,'The English Patient','英国病人','安东尼·明格拉',1996,'United States','33811-the-english-patient','2026-12-08'],
  [1339,'Grizzly Man','灰熊人','沃纳·赫尔佐格',2005,'United States','34209-grizzly-man','2026-12-08'],
  [1340,'The Shop Around the Corner','街角的商店','恩斯特·刘别谦',1940,'United States','29034-the-shop-around-the-corner'],
  [1341,'Martin Scorsese’s World Cinema Project No. 6','马丁·斯科塞斯的世界电影计划 6','多位导演',1965,'','9179-martin-scorsese-s-world-cinema-project-no-6','2027-01-19','set'],
  [1342,'Deliverance','激流四勇士','约翰·保曼',1972,'United States','34864-deliverance','2027-01-26'],
  [1343,'Career Girls','职业女郎','迈克·李',1997,'United Kingdom','28856-career-girls','2027-01-19'],
  [1344,'Chocolat','巧克力','克莱尔·德尼',1988,'France','29200-chocolat','2027-01-26'],
  [1345,'Victor Sjöström’s Hollywood Masterworks','维克多·斯约斯特洛姆好莱坞杰作集','维克多·斯约斯特洛姆',1924,'United States','9363-victor-sjostrom-s-hollywood-masterworks','2027-02-09','set'],
  [1346,'Kung Fu Hustle','功夫','周星驰',2004,'Hong Kong','33768-kung-fu-hustle','2027-02-09'],
  [1347,'Ruggles of Red Gap','风雨血痕','莱奥·麦卡雷',1935,'United States','28992-ruggles-of-red-gap','2027-02-16'],
  [1348,'Jay Kelly','影星杰·凯利','诺亚·鲍姆巴赫',2025,'United States','36010-jay-kelly','2027-02-16'],
  [1349,'The Sweet Hereafter','意外的春天','阿托姆·伊戈扬',1997,'Canada','29271-the-sweet-hereafter','2027-02-23'],
  [1350,'The Shining','闪灵','斯坦利·库布里克',1980,'United Kingdom','35285-the-shining','2027-03-16'],
  [1351,'Good Will Hunting','心灵捕手','格斯·范·桑特',1997,'United States','35226-good-will-hunting','2027-03-16'],
  [1352,'Gunman’s Walk','父子枭雄','菲尔·卡尔森',1958,'United States','36199-gunman-s-walk','2027-03-09'],
  [1353,'Michael Clayton','迈克尔·克莱顿','托尼·吉尔罗伊',2007,'United States','35480-michael-clayton','2027-03-23'],
  [1354,'I Shot Andy Warhol','我杀了安迪·沃霍尔','玛丽·哈伦',1996,'United States','35811-i-shot-andy-warhol','2027-03-30'],
]

export default releases.map(([spine,title,zh,director,year,country,slug,releaseDate,kind='film'])=>{
  const type = kind==='set' ? 'boxsets' : 'films'
  const id = type+':'+slug.split('-')[0]
  return {spine,title,zh,director,year,country,id,releaseDate,kind,url:'https://www.criterion.com/'+type+'/'+slug}
})
