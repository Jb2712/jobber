"""Batch 1: 20 questions across categories (no tag teams). Generates content/questions/40-batch1.json.
Answers start as drafts; scripts/content/check_sources.py promotes them after checking the cited list page."""
import json
J,U,M,ME,WC,HF='jobber','undercard','midcarder','main-eventer','world-champion','hall-of-famer'
def A(name,wiki,est,*aliases,**kw):
    d={'name':name,'aliases':list(aliases),'wiki':wiki,'est':est}; d.update(kw); return d
def Q(id,text,scope,expl,cat,themes,diff,cutoff,src,answers):
    return {'id':id,'text':text,'scope':scope,'explanation':expl,'category':cat,'themes':themes,'difficulty':diff,'cutoff':cutoff,'status':'draft',
            'sources':[{'url':'https://en.wikipedia.org/wiki/'+src.replace(' ','_'),'title':src+' (Wikipedia)','accessed':'2026-12-08'}],
            'verification':{'method':'pending','date':'2026-12-08','by':'content-team'},'answers':answers}
qs=[
Q('womens-royal-rumble-winners-2018-2025',"Name a winner of the women's Royal Rumble match.","Any women's Royal Rumble match winner, 2018–2025.",
 "The women's Royal Rumble began in 2018. Charlotte Flair has won it twice (2020 and 2025).",'royal-rumble',['royal-rumble','womens'],2,'2025-12-31','Royal Rumble match',[
 A('Asuka','Asuka (wrestler)',M,'Kana'),A('Becky Lynch','Becky Lynch',U,'The Man','Becky'),A('Charlotte Flair','Charlotte Flair',J,'Charlotte','Ashley Fliehr'),
 A('Bianca Belair','Bianca Belair',M,'Bianca','EST of WWE'),A('Ronda Rousey','Ronda Rousey',U,'Rowdy Ronda','Ronda'),A('Rhea Ripley','Rhea Ripley',U,'Rhea','Mami'),A('Bayley','Bayley (wrestler)',ME,'Pamela Martinez')]),
Q('mens-money-in-the-bank-winners-2005-2024',"Name a winner of a men's Money in the Bank ladder match.","Any men's Money in the Bank ladder match winner, 2005–2024.",
 "The match debuted at WrestleMania 21 in 2005. Several years had two winners, one per brand; CM Punk won back to back in 2008 and 2009.",'stipulations',['modern-wwe'],3,'2024-12-31','Money in the Bank ladder match',[
 A('Edge','Edge (wrestler)',J,'Adam Copeland','Rated R Superstar'),A('Rob Van Dam','Rob Van Dam',U,'RVD'),A('Mr. Kennedy','Mr. Kennedy',WC,'Ken Kennedy','Mr Kennedy','Ken Anderson'),
 A('CM Punk','CM Punk',J,'Punk','Phil Brooks'),A('Jack Swagger','Jake Hager',ME,'Swagger','Jake Hager'),A('Kane','Kane (wrestler)',M,'Glenn Jacobs'),A('The Miz','The Miz',U,'Miz','Mike Mizanin'),
 A('Daniel Bryan','Bryan Danielson',U,'Bryan Danielson','Bryan'),A('Alberto Del Rio','Alberto Del Rio',ME,'Del Rio','Alberto El Patron'),A('Dolph Ziggler','Dolph Ziggler',M,'Ziggler','Nic Nemeth'),
 A('John Cena','John Cena',J,'Cena'),A('Damien Sandow','Damien Sandow',HF,'Sandow','Aron Rex'),A('Randy Orton','Randy Orton',M,'Orton'),A('Seth Rollins','Seth Rollins',U,'Rollins','Seth Freakin Rollins'),
 A('Sheamus','Sheamus',ME),A('Dean Ambrose','Jon Moxley',M,'Ambrose','Jon Moxley'),A('Baron Corbin','Baron Corbin',ME,'Corbin','King Corbin','Happy Corbin'),
 A('Braun Strowman','Braun Strowman',M,'Strowman','Braun'),A('Brock Lesnar','Brock Lesnar',U,'Lesnar','Brock'),A('Otis','Otis (wrestler)',ME,'Otis Dozovic'),A('Big E','Big E',ME,'Big E Langston','Ettore Ewen'),
 A('Theory','Austin Theory',ME,'Austin Theory'),A('Damian Priest','Damian Priest',ME,'Priest','Punishment Martinez'),A('Drew McIntyre','Drew McIntyre',M,'McIntyre','Drew Galloway')]),
Q('womens-money-in-the-bank-winners-2017-2024',"Name a winner of a women's Money in the Bank ladder match.","Any women's Money in the Bank ladder match winner, 2017–2024.",
 "The first women's Money in the Bank ladder match was in 2017. Carmella won the first one twice: the original result was overturned and the match was rerun.",'stipulations',['womens','modern-wwe'],3,'2024-12-31','Money in the Bank ladder match',[
 A('Carmella','Carmella (wrestler)',M,'Leah Van Dale'),A('Alexa Bliss','Alexa Bliss',U,'Alexa','Lexi'),A('Bayley','Bayley (wrestler)',M,'Pamela Martinez'),A('Asuka','Asuka (wrestler)',U,'Kana'),
 A('Nikki A.S.H.','Nikki Cross',WC,'Nikki Cross','Nikki ASH','Nikki Ash'),A('Liv Morgan','Liv Morgan',U,'Liv'),A('Iyo Sky','Io Shirai',ME,'Io Shirai','Iyo'),A('Tiffany Stratton','Tiffany Stratton',M,'Tiffy','Tiffany')]),
Q('king-of-the-ring-winners-1985-2024',"Name a winner of WWE's King of the Ring tournament.","Any WWF/WWE King of the Ring tournament winner, 1985–2024.",
 "The tournament ran yearly from 1985 to 2002, then sporadically. Bret Hart won it twice (1991 and 1993), and Stone Cold Steve Austin's 1996 win gave us 'Austin 3:16'.",'history',['attitude-era'],4,'2024-12-31','King of the Ring tournament',[
 A('Don Muraco','Don Muraco',HF,'Magnificent Muraco'),A('Harley Race','Harley Race',WC,'King Harley Race'),A('Randy Savage','Randy Savage',U,'Macho Man','Macho Man Randy Savage'),
 A('Ted DiBiase','Ted DiBiase',ME,'Million Dollar Man','Ted Dibiase Sr'),A('Tito Santana','Tito Santana',WC),A('Bret Hart','Bret Hart',U,'The Hitman','Bret Hitman Hart'),
 A('Owen Hart','Owen Hart',M,'Owen','King of Harts'),A('Mabel','Viscera (wrestler)',WC,'King Mabel','Viscera','Big Daddy V'),A('Stone Cold Steve Austin','Stone Cold Steve Austin',J,'Steve Austin','Stone Cold','Austin'),
 A('Triple H','Triple H',U,'HHH','Hunter Hearst Helmsley'),A('Ken Shamrock','Ken Shamrock',ME,'Shamrock'),A('Billy Gunn','Billy Gunn',WC,'Mr. Ass','Bad Ass Billy Gunn'),
 A('Kurt Angle','Kurt Angle',M,'Angle'),A('Edge','Edge (wrestler)',M,'Adam Copeland'),A('Brock Lesnar','Brock Lesnar',U,'Lesnar'),A('Booker T','Booker T',M,'King Booker'),
 A('William Regal','William Regal',ME,'King Regal','Lord Steven Regal','Steven Regal'),A('Sheamus','Sheamus',ME,'King Sheamus'),A('Wade Barrett','Wade Barrett',ME,'King Barrett','Bad News Barrett'),
 A('Baron Corbin','Baron Corbin',ME,'King Corbin'),A('Xavier Woods','Xavier Woods',ME,'King Woods','King Xavier Woods'),A('Gunther','Gunther (wrestler)',M,'Walter','Ring General')]),
Q('wwe-2k-cover-stars',"Name a wrestler who appeared on the standard-edition cover of a WWE 2K game.","Standard-edition cover athletes of WWE 2K14 to WWE 2K25 (not deluxe or special editions).",
 "2K took over the series with WWE 2K14 (The Rock). WWE 2K20 had a dual cover; there was no WWE 2K21.",'video-games',['video-games'],2,'2025-03-31','WWE 2K',[
 A('The Rock','Dwayne Johnson',J,'Rock','Dwayne Johnson'),A('John Cena','John Cena',J,'Cena'),A('Stone Cold Steve Austin','Stone Cold Steve Austin',U,'Steve Austin','Stone Cold'),
 A('Brock Lesnar','Brock Lesnar',U,'Lesnar'),A('Seth Rollins','Seth Rollins',M,'Rollins'),A('AJ Styles','AJ Styles',M,'A.J. Styles','Styles'),A('Becky Lynch','Becky Lynch',ME,'The Man'),
 A('Roman Reigns','Roman Reigns',U,'Reigns','Roman'),A('Rey Mysterio','Rey Mysterio',ME,'Mysterio','Rey Mysterio Jr'),A('Cody Rhodes','Cody Rhodes',M,'Cody','American Nightmare')]),
Q('wwf-managers-1980s',"Name someone who managed wrestlers on WWF television in the 1980s.","On-screen managers and valets who guided wrestlers in the WWF between 1980 and 1989.",
 "The 1980s WWF was the golden age of the heel manager, from Bobby Heenan's family to Jimmy Hart's megaphone.",'managers',['history'],3,'1989-12-31','Manager (professional wrestling)',[
 A('Bobby Heenan','Bobby Heenan',J,'The Brain','Bobby The Brain Heenan','Heenan'),A('Jimmy Hart','Jimmy Hart',U,'Mouth of the South'),A('Mr. Fuji','Mr. Fuji',M,'Mr Fuji','Fuji'),
 A('Classy Freddie Blassie','Freddie Blassie',ME,'Freddie Blassie','Fred Blassie'),A('Captain Lou Albano','Lou Albano',M,'Lou Albano','Albano'),A('Slick','Slick (wrestling)',ME,'The Doctor of Style'),
 A('The Grand Wizard','The Grand Wizard of Wrestling',HF,'Grand Wizard','Ernie Roth'),A('Johnny Valiant','Johnny Valiant',HF,'Luscious Johnny Valiant'),A('Miss Elizabeth','Miss Elizabeth',U,'Elizabeth'),
 A('Sensational Sherri','Sherri Martel',ME,'Sherri Martel','Sherri'),A('Arnold Skaaland','Arnold Skaaland',HF,'Golden Boy Arnold Skaaland'),A('Brother Love','Bruce Prichard',WC,'Bruce Prichard'),
 A('Frenchy Martin','Frenchy Martin',HF,'Frenchy'),A('Coach','Coach (wrestling)',HF,'The Coach')]),
Q('d-generation-x-members',"Name a member of D-Generation X.","Any wrestler who was a member of D-Generation X in WWF/WWE, 1997–2010.",
 "DX formed in 1997 around Shawn Michaels, Triple H, Chyna and Rick Rude. X-Pac and the New Age Outlaws joined in 1998.",'factions',['attitude-era'],1,'2010-12-31','D-Generation X',[
 A('Shawn Michaels','Shawn Michaels',J,'HBK','Heartbreak Kid'),A('Triple H','Triple H',J,'HHH'),A('Chyna','Chyna',U,'Joanie Laurer'),A('Rick Rude','Rick Rude',ME,'Ravishing Rick Rude'),
 A('X-Pac','Sean Waltman',M,'Sean Waltman','1-2-3 Kid','Syxx'),A('Road Dogg','Road Dogg',M,'Jesse James','Brian James'),A('Billy Gunn','Billy Gunn',M,'Mr. Ass'),A('Tori','Tori (wrestler)',HF)]),
Q('wwe-divas-champions',"Name a wrestler who held the WWE Divas Championship.","Any WWE Divas Champion, 2008–2016.",
 "Michelle McCool was the first Divas Champion in 2008; Charlotte was the last before it was replaced by the WWE Women's Championship in 2016.",'womens',['womens'],3,'2016-04-03','WWE Divas Championship',[
 A('Michelle McCool','Michelle McCool',M,'McCool'),A('Maryse','Maryse Ouellet',ME,'Maryse Ouellet'),A('Melina','Melina Perez',ME,'Melina Perez'),A('Jillian Hall','Jillian Hall',HF) if False else A('Eve Torres','Eve Torres',M,'Eve'),
 A('Alicia Fox','Alicia Fox',ME,'Foxy'),A('Natalya','Natalya Neidhart',M,'Nattie','Natalya Neidhart'),A('Brie Bella','Brie Bella',M,'Brie'),A('Kelly Kelly','Kelly Kelly',ME,'Barbie Blank'),
 A('Beth Phoenix','Beth Phoenix',M,'Glamazon'),A('Layla','Layla El',WC,'Layla El'),A('Kaitlyn','Kaitlyn (wrestler)',WC),A('AJ Lee','AJ Lee',U,'A.J. Lee','AJ Mendez'),
 A('Paige','Paige (wrestler)',U,'Saraya'),A('Nikki Bella','Nikki Bella',U,'Nikki'),A('Charlotte Flair','Charlotte Flair',J,'Charlotte')]),
Q('nxt-champions-2012-2023',"Name a wrestler who held the NXT Championship.","Any NXT Champion from the title's creation in 2012 to the end of 2023.",
 "Seth Rollins was the first NXT Champion in 2012. The title became a launch pad: Kevin Owens, Finn Bálor and Shinsuke Nakamura all held it before main-roster stardom.",'nxt',['nxt'],3,'2023-12-31','NXT Championship',[
 A('Seth Rollins','Seth Rollins',U,'Tyler Black'),A('Big E','Big E',M,'Big E Langston'),A('Bo Dallas','Bo Dallas',WC,'Uncle Howdy','Bo Rotundo'),A('Adrian Neville','Neville (wrestler)',ME,'Neville','PAC'),
 A('Sami Zayn','Sami Zayn',M,'El Generico','Zayn'),A('Kevin Owens','Kevin Owens',U,'KO','Kevin Steen'),A('Finn Bálor','Finn Bálor',J,'Finn Balor','Prince Devitt','Balor'),
 A('Samoa Joe','Samoa Joe',U),A('Shinsuke Nakamura','Shinsuke Nakamura',M,'Nakamura'),A('Bobby Roode','Bobby Roode',ME,'Glorious','Robert Roode'),A('Drew McIntyre','Drew McIntyre',M,'Drew Galloway'),
 A('Andrade','Andrade El Idolo',WC,'Andrade Cien Almas','Andrade Almas','La Sombra'),A('Aleister Black','Aleister Black',ME,'Malakai Black','Tommy End'),A('Tommaso Ciampa','Tommaso Ciampa',M,'Ciampa'),
 A('Adam Cole','Adam Cole',M,'Cole'),A('Karrion Kross','Karrion Kross',ME,'Killer Kross'),A('Bron Breakker','Bron Breakker',M,'Breakker'),A('Dolph Ziggler','Dolph Ziggler',WC,'Ziggler'),
 A('Carmelo Hayes','Carmelo Hayes',ME,'Melo'),A('Ilja Dragunov','Ilja Dragunov',ME,'Dragunov','Mad Dragon')]),
Q('ecw-brand-champions-2006-2010',"Name a wrestler who held the ECW Championship during WWE's ECW brand era.","Holders of the ECW World / ECW Championship from June 2006 to February 2010.",
 "WWE revived ECW as a third brand in 2006 with Rob Van Dam as champion. Ezekiel Jackson was the final champion when the brand closed in 2010.",'ecw',['ruthless-aggression'],4,'2010-02-16','ECW Championship',[
 A('Rob Van Dam','Rob Van Dam',J,'RVD'),A('Big Show','Big Show',U,'Paul Wight','The Giant'),A('Bobby Lashley','Bobby Lashley',U,'Lashley'),A('Vince McMahon','Vince McMahon',M,'Mr. McMahon'),
 A('John Morrison','John Morrison (wrestler)',ME,'Johnny Nitro','Johnny Mundo'),A('CM Punk','CM Punk',U,'Punk'),A('Chavo Guerrero','Chavo Guerrero Jr.',WC,'Chavo','Chavo Guerrero Jr'),
 A('Kane','Kane (wrestler)',M),A('Mark Henry','Mark Henry',M,'Worlds Strongest Man'),A('Matt Hardy','Matt Hardy',ME,'Hardy'),A('Jack Swagger','Jake Hager',WC,'Swagger'),
 A('Christian','Christian Cage',M,'Christian Cage','Captain Charisma'),A('Ezekiel Jackson','Ezekiel Jackson',HF,'Zeke')]),
Q('celebrities-wrestlemania-matches',"Name a celebrity from outside wrestling who competed in a match at WrestleMania.","Athletes and entertainers best known outside pro wrestling who took part in a WrestleMania match, up to WrestleMania 40 (2024).",
 "From Mr. T in the first WrestleMania main event to Bad Bunny and Logan Paul, WrestleMania has always brought in outside stars. Logan Paul later became a full-time WWE wrestler.",'wrestlemania',['wrestlemania'],2,'2024-04-07','WrestleMania',[
 A('Mr. T','Mr. T',J,'Mr T','Laurence Tureaud'),A('Lawrence Taylor','Lawrence Taylor',M,'LT'),A('Butterbean','Butterbean',WC,'Eric Esch'),A('Floyd Mayweather','Floyd Mayweather Jr.',U,'Floyd Mayweather Jr','Mayweather'),
 A('Snooki','Snooki',ME,'Nicole Polizzi'),A("Shaquille O'Neal",'Shaquille O\'Neal',M,'Shaq','Shaquille Oneal'),A('Rob Gronkowski','Rob Gronkowski',M,'Gronk'),A('Bad Bunny','Bad Bunny',U),
 A('Logan Paul','Logan Paul',J),A('Pat McAfee','Pat McAfee',M,'McAfee'),A('Johnny Knoxville','Johnny Knoxville',ME,'Knoxville')]),
Q('raw-womens-champions-2016-2023',"Name a wrestler who held the WWE Raw Women's Championship.","Holders of the Raw Women's Championship lineage from April 2016 until its 2023 renaming.",
 "Charlotte Flair was the first holder when the title replaced the Divas Championship in 2016. The lineage became the Women's World Championship in 2023.",'championships',['womens','modern-wwe'],2,'2023-06-30',"WWE Women's Championship",[
 A('Charlotte Flair','Charlotte Flair',J,'Charlotte'),A('Sasha Banks','Mercedes Moné',U,'Mercedes Mone','The Boss'),A('Bayley','Bayley (wrestler)',M),A('Alexa Bliss','Alexa Bliss',U,'Alexa'),
 A('Nia Jax','Nia Jax',ME,'Nia'),A('Ronda Rousey','Ronda Rousey',U,'Ronda'),A('Becky Lynch','Becky Lynch',U,'The Man'),A('Asuka','Asuka (wrestler)',M),A('Rhea Ripley','Rhea Ripley',M,'Mami'),A('Bianca Belair','Bianca Belair',M,'Bianca')]),
Q('four-horsemen-members',"Name a member of the Four Horsemen.","Any official member of the Four Horsemen in NWA/WCW, 1985–1999, including manager J.J. Dillon.",
 "Ric Flair, Arn Anderson, Ole Anderson and Tully Blanchard formed the original group in 1985 with manager J.J. Dillon. Many others wore the four fingers later.",'factions',['history'],3,'1999-12-31','The Four Horsemen (professional wrestling)',[
 A('Ric Flair','Ric Flair',J,'Nature Boy'),A('Arn Anderson','Arn Anderson',U,'The Enforcer','Double A'),A('Ole Anderson','Ole Anderson',M),A('Tully Blanchard','Tully Blanchard',M,'Tully'),
 A('J.J. Dillon','J. J. Dillon',ME,'JJ Dillon'),A('Lex Luger','Lex Luger',ME,'Luger'),A('Barry Windham','Barry Windham',ME,'Windham'),A('Sid Vicious','Sycho Sid',WC,'Sid','Sycho Sid','Sid Justice'),
 A('Paul Roma','Paul Roma',HF),A('Brian Pillman','Brian Pillman',WC,'Pillman'),A('Chris Benoit','Chris Benoit',ME,'Benoit'),A('Steve McMichael','Steve McMichael',WC,'Mongo'),
 A('Curt Hennig','Curt Hennig',WC,'Mr. Perfect','Mr Perfect'),A('Dean Malenko','Dean Malenko',WC,'Malenko')]),
Q('ministry-of-darkness-members',"Name a member of the Ministry of Darkness.","Any member of the Undertaker's Ministry of Darkness, 1998–1999 (not the later Corporate Ministry additions).",
 "The Undertaker gathered the Acolytes, the Brood and Paul Bearer into his Ministry of Darkness in late 1998, before merging with the Corporation in 1999.",'attitude-era',['attitude-era','factions'],3,'1999-12-31','The Ministry of Darkness',[
 A('The Undertaker','The Undertaker',J,'Undertaker','Taker','Deadman'),A('Paul Bearer','Paul Bearer',U,'Bearer'),A('Bradshaw','John "Bradshaw" Layfield',M,'JBL','John Bradshaw Layfield'),
 A('Faarooq','Ron Simmons',M,'Ron Simmons','Farooq'),A('Mideon','Dennis Knight',WC,'Phineas Godwinn','Dennis Knight'),A('Viscera','Viscera (wrestler)',ME,'Mabel','Big Daddy V'),
 A('Edge','Edge (wrestler)',U,'Adam Copeland'),A('Christian','Christian Cage',M,'Christian Cage'),A('Gangrel','Gangrel (wrestler)',ME)]),
Q('celebrity-hall-of-fame-inductees',"Name a celebrity inducted into the WWE Hall of Fame's celebrity wing.","Celebrity wing inductees, 2004–2024.",
 "The celebrity wing honours outside stars who played a part in WWE history, from baseball's Pete Rose to Snoop Dogg.",'hall-of-fame',['history'],3,'2024-12-31','List of WWE Hall of Fame inductees',[
 A('Pete Rose','Pete Rose',U),A('William Perry','William Perry',WC,'Refrigerator Perry','The Fridge'),A('Bob Uecker','Bob Uecker',ME,'Uecker'),A('Drew Carey','Drew Carey',M),
 A('Mike Tyson','Mike Tyson',J,'Iron Mike','Tyson'),A('Donald Trump','Donald Trump',J,'Trump'),A('Mr. T','Mr. T',U,'Mr T'),A('Arnold Schwarzenegger','Arnold Schwarzenegger',M,'Arnold'),
 A('Snoop Dogg','Snoop Dogg',M,'Snoop'),A('Kid Rock','Kid Rock',ME)]),
Q('wwf-champions-1980s',"Name a wrestler who held the WWF Championship in the 1980s.","Anyone who held the WWF (World Heavyweight) Championship between 1980 and 1989.",
 "Bob Backlund's long reign ended in December 1983 against the Iron Sheik, who lost to Hulk Hogan weeks later. André the Giant's 1988 reign lasted mere seconds.",'championships',['history','championships'],1,'1989-12-31','List of WWE Champions',[
 A('Bob Backlund','Bob Backlund',ME,'Backlund'),A('The Iron Sheik','The Iron Sheik',M,'Iron Sheik','Sheik'),A('Hulk Hogan','Hulk Hogan',J,'Hogan','Hulkster'),
 A('André the Giant','André the Giant',U,'Andre the Giant','Andre'),A('Randy Savage','Randy Savage',U,'Macho Man')]),
Q('n64-wrestling-games',"Name a pro wrestling video game released on the Nintendo 64.","Wrestling games released for the Nintendo 64 in any region, including Japan-only releases.",
 "THQ's AKI-developed games, from WCW vs. nWo: World Tour to WWF No Mercy, made the N64 a wrestling machine.",'video-games',['video-games'],4,'2001-12-31','List of professional wrestling video games',[
 A('WCW vs. nWo: World Tour','WCW vs. nWo: World Tour',M,'World Tour','WCW vs nWo World Tour'),A('WCW/nWo Revenge','WCW/nWo Revenge',U,'Revenge','WCW nWo Revenge'),
 A('WWF War Zone','WWF War Zone',M,'War Zone','Warzone'),A('WWF Attitude','WWF Attitude',M,'Attitude'),A('WWF WrestleMania 2000','WWF WrestleMania 2000',U,'WrestleMania 2000'),
 A('WWF No Mercy','WWF No Mercy',J,'No Mercy'),A('WCW Nitro','WCW Nitro (video game)',ME,'Nitro'),A('WCW Mayhem','WCW Mayhem',ME,'Mayhem'),
 A('WCW Backstage Assault','WCW Backstage Assault',WC,'Backstage Assault'),A('Virtual Pro Wrestling 64','Virtual Pro Wrestling 64',HF,'Virtual Pro Wrestling','VPW64'),
 A('Virtual Pro Wrestling 2','Virtual Pro Wrestling 2',HF,'VPW2')]),
Q('andre-the-giant-battle-royal-winners',"Name a winner of the André the Giant Memorial Battle Royal.","Winners of the WrestleMania-weekend André the Giant Memorial Battle Royal, 2014–2022.",
 "The battle royal debuted at WrestleMania XXX in 2014. It was not held in 2020.",'wrestlemania',['wrestlemania'],4,'2022-12-31','André the Giant Memorial Trophy',[
 A('Cesaro','Claudio Castagnoli',ME,'Claudio Castagnoli','Antonio Cesaro'),A('Big Show','Big Show',U,'Paul Wight'),A('Baron Corbin','Baron Corbin',M,'Corbin'),
 A('Mojo Rawley','Mojo Rawley',WC,'Mojo'),A('Matt Hardy','Matt Hardy',M),A('Braun Strowman','Braun Strowman',U,'Strowman'),A('Jey Uso','Jey Uso',U,'Main Event Jey'),A('Madcap Moss','Riddick Moss',HF,'Riddick Moss')]),
Q('wwf-champions-attitude-era',"Name a wrestler who won the WWF Championship between 1997 and 2001.","Anyone who won the WWF Championship from January 1997 to December 2001.",
 "The Attitude Era title picture ran from Shawn Michaels and Bret Hart through Stone Cold, The Rock and Mankind, plus a brief reign for Vince McMahon himself.",'attitude-era',['attitude-era','championships'],2,'2001-12-31','List of WWE Champions',[
 A('Shawn Michaels','Shawn Michaels',U,'HBK'),A('Sycho Sid','Sycho Sid',WC,'Sid','Sid Vicious'),A('Undertaker','The Undertaker',U,'The Undertaker','Taker'),A('Bret Hart','Bret Hart',M,'The Hitman'),
 A('Stone Cold Steve Austin','Stone Cold Steve Austin',J,'Steve Austin','Stone Cold'),A('Kane','Kane (wrestler)',M),A('The Rock','Dwayne Johnson',J,'Rock'),A('Mankind','Mick Foley',M,'Mick Foley','Cactus Jack','Dude Love'),
 A('Triple H','Triple H',U,'HHH'),A('Vince McMahon','Vince McMahon',ME,'Mr. McMahon'),A('Big Show','Big Show',ME,'Paul Wight'),A('Kurt Angle','Kurt Angle',M,'Angle'),A('Chris Jericho','Chris Jericho',ME,'Y2J','Jericho')]),
Q('undisputed-champions-2001-2002',"Name a wrestler who held the Undisputed WWF/WWE Championship.","Holders of the Undisputed Championship from December 2001 until the title split in September 2002.",
 "Chris Jericho unified the WWF and WCW world titles at Vengeance 2001. Brock Lesnar was the last undisputed champion before the brand split divided the belts.",'championships',['ruthless-aggression','championships'],3,'2002-09-30','Undisputed WWF Championship',[
 A('Chris Jericho','Chris Jericho',M,'Y2J','Jericho'),A('Triple H','Triple H',U,'HHH'),A('Hulk Hogan','Hulk Hogan',U,'Hogan','Hollywood Hogan'),A('The Undertaker','The Undertaker',U,'Undertaker','Taker'),
 A('The Rock','Dwayne Johnson',J,'Rock'),A('Brock Lesnar','Brock Lesnar',J,'Lesnar')]),
]
json.dump(qs, open('content/questions/40-batch1.json','w'), indent=1, ensure_ascii=False)
print(len(qs),'questions')
