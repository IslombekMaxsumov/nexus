const SPEECH = (() => {
  const WPS = 1.9;
  const GAP = 0.8;

  const chapters = [
    {
      id: 'intro',
      title: 'KIRISH',
      paras: [
        'Assalomu alaykum, hurmatli ustozlar, ota-onalar va do‘stlar!',
        'Bugun sizlarga NEXUS loyihamni taqdim qilmoqchiman. NEXUS — bu brauzerda ishlaydigan shahar simulyatsiyasi.',
        'Oddiy o‘yinlarda binolar ko‘pincha shunchaki shaharni chiroyli ko‘rsatish uchun quriladi. NEXUSda esa har bir binoning o‘z vazifasi bor. Uylarda odamlar yashaydi, elektr stansiyalari energiya ishlab chiqaradi, nasoslar suv yetkazadi, do‘konlar esa ish o‘rinlari yaratadi.',
        'Loyihaning asosiy g‘oyasi shuki, shahardagi barcha tizimlar bir-biriga bog‘langan. Bir joyda yuz bergan o‘zgarish butun shaharga ta’sir qilishi mumkin.',
        'Hozir buni jonli simulyatsiyada ko‘rsataman. Ekranda ko‘rayotgan raqamlaringiz oldindan yozilmagan — ularni dastur real vaqt rejimida hisoblaydi.',
      ],
      short: 'Assalomu alaykum! Mening loyiham — NEXUS, brauzerda ishlaydigan shahar simulyatsiyasi. Unda elektr, suv, aholi va byudjet bir-biriga bog‘langan. Buni hozir jonli simulyatsiyada ko‘rsataman.',
      screen: 'NEXUS nomi va shiori → shaharning umumiy ko‘rinishi.',
      demos: 'Ochilish sahifasi → shaharning umumiy ko‘rinishi → «raqamlar jonli hisoblanadi» degan yozuv.',
      advance: '«...real vaqt rejimida hisoblaydi» deganingizdan keyin keyingi bobga o‘ting.',
    },
    {
      id: 'city',
      title: 'SHAHAR',
      paras: [
        'Mana, bu Daryobo‘yi — NEXUSdagi namunaviy shaharimiz. Hozir bu yerda 230 nafar aholi yashaydi.',
        'Simulyatsiya kunlar davomida ishlaydi. Har bir kun o‘tishi bilan aholining soni, elektr va suv ta’minoti hamda boshqa ko‘rsatkichlar o‘zgaradi.',
        'Xaritaga qarasangiz, turar-joy binolari va do‘konlarni ko‘rishingiz mumkin. Uylarda odamlar yashaydi va soliq to‘laydi. Do‘konlar esa aholiga ish beradi va shahar byudjetiga daromad keltiradi.',
        'Shaharda ikkita elektr stansiyasi bor: ko‘mir elektr stansiyasi va quyosh stansiyasi. Ular birgalikda shaharni elektr bilan ta’minlaydi.',
        'Suv esa daryo bo‘yidagi nasos va suv minorasi orqali yetkaziladi. Yashil bog‘lar ham muhim — ular atrofdagi aholining mamnunligiga ijobiy ta’sir qiladi.',
        'Endi yon panellarga e’tibor bering. Chap tomonda byudjet, aholi, elektr, suv, mamnunlik va bandlik kabi asosiy ko‘rsatkichlar bor. O‘ng tomonda esa grafiklar va shaharda sodir bo‘layotgan voqealar tarixi joylashgan.',
        'Bularning barchasi simulyatsiya davomida o‘zgarib boradi.',
      ],
      short: 'Bu — Daryobo‘yi shahri, unda 230 nafar odam yashaydi. Uylar, do‘konlar, elektr stansiyalari va suv inshootlari bor. Chap tomonda asosiy ko‘rsatkichlar, o‘ng tomonda grafiklar.',
      screen: 'Shahar kartochkasi → uylar va do‘konlar → elektr stansiyalari → suv inshootlari va bog‘lar → yon panellar.',
      demos: 'Shahar kartochkasi → uylar va do‘konlar → elektr stansiyalari → suv va bog‘lar → ko‘rsatkichlar paneli.',
      advance: '«...o‘zgarib boradi» deganingizdan keyin o‘ting.',
    },
    {
      id: 'systems',
      title: 'O‘ZARO BOG‘LIQ TIZIMLAR',
      paras: [
        'Endi simulyatsiyani ishga tushiramiz va bir necha kun oldinga o‘tamiz.',
        'Ko‘rib turganingizdek, aholi soni asta-sekin ortmoqda. Shaharda bo‘sh uylar borligi sababli yangi odamlar ko‘chib kelmoqda.',
        'Lekin aholi ko‘payishi bilan elektr va suvga bo‘lgan talab ham oshadi. Buni o‘ng tomondagi grafiklarda ham ko‘rish mumkin.',
        'Eng qiziq tomoni esa — bu tizimlarning bir-biriga bog‘liqligi.',
        'Masalan, suv nasosi va suv minorasi ishlashi uchun elektr kerak. Ko‘mir elektr stansiyasiga esa suv kerak. Demak, elektr yetishmasa, suv ta’minoti ham yomonlashadi. Suv kamayganda esa elektr ishlab chiqarish ham qiyinlashadi.',
        'Bu bilan muammo tugamaydi. Elektr yoki suv yetishmasa, do‘konlar ham normal ishlay olmaydi. Natijada ish o‘rinlari va aholining mamnunligi kamayadi.',
        'Hozir elektr tarmog‘i deyarli to‘liq ishlayapti. Keling, simulyatsiyani davom ettirib, nima bo‘lishini ko‘ramiz.',
      ],
      short: 'Vaqt o‘tishi bilan aholi ko‘paymoqda va elektr talabi oshmoqda. Suv inshootlari elektr bilan, ko‘mir stansiyasi esa suv bilan ishlaydi — biri yetmasa, ikkinchisi ham kamayadi.',
      screen: 'Uch kun oldinga → aholi va elektr grafiklari → tizimlar bog‘liqligi → tarmoq yuklamasi.',
      demos: '3 ta kun hisoblanadi → «O‘sish talabni oshiradi» → «Tizimlar bir-biriga bog‘liq» → «Tarmoq deyarli to‘lgan».',
      advance: '«...nima bo‘lishini ko‘ramiz» deganingizdan keyin o‘ting.',
    },
    {
      id: 'problems',
      title: 'KUTILMAGAN MUAMMOLAR',
      paras: [
        'Mana, shahar o‘sishda davom etdi, lekin elektr stansiyalarining quvvati endi yetmayapti.',
        'Ko‘rib turganingizdek, elektrga bo‘lgan talab mavjud quvvatdan oshib ketdi. Elektr ko‘rsatkichi ham qizil rangga o‘tdi.',
        'Endi suvga qarang. Elektr yetishmagani sababli nasoslar avvalgidek ishlay olmayapti va suv zaxirasi kamayishni boshladi.',
        'Ya’ni bitta muammo boshqa tizimlarga ham ta’sir qildi.',
        'NEXUS bu vaziyatni aniqlab, elektr tanqisligi haqida xabar berdi. Bu shunchaki tasodifiy hodisa emas — u shahardagi talab va mavjud quvvat o‘rtasidagi farq sababli yuzaga keldi.',
        'Endi bu muammoni qanday hal qilishni tanlashimiz kerak.',
      ],
      short: 'Aholi o‘sdi va elektr talabi quvvatdan oshib ketdi. Elektr yetmagani uchun suv ham kamaydi. NEXUS elektr tanqisligi haqida xabar berdi — endi qaror qabul qilishimiz kerak.',
      screen: 'Yana uch kun → elektr tanqisligi → suv kamayishi → hodisa kartochkasi.',
      demos: 'Kun hisoblanadi → tanqislik boshlanadi → «Tanqislik tarqalmoqda» kartochkasi → elektr tanqisligi hodisasi.',
      advance: '«...qanday hal qilishni tanlashimiz kerak» deganingizdan keyin o‘ting.',
    },
    {
      id: 'decisions',
      title: 'QARORLAR VA YECHIMLAR',
      paras: [
        'Xo‘sh, endi nima qilish mumkin?',
        'Bizda uchta variant bor.',
        'Birinchisi — qo‘shni tarmoqdan vaqtincha elektr sotib olish. Bu muammoni tez hal qiladi, lekin har kuni pul talab qiladi.',
        'Ikkinchisi — elektrni navbat bilan o‘chirish. Bunda pul sarflanmaydi, ammo aholining mamnunligi pasayadi.',
        'Uchinchi variant esa hozircha hech narsa qilmasdan, yangi elektr stansiyasini keyinroq qurish.',
        'Men birinchi variantni tanlayman.',
        'Ko‘rdingizmi? Elektr ta’minoti tiklandi va tanqislik yo‘qoldi. Elektr qaytgach, suv nasoslari ham yana normal ishlay boshlaydi.',
        'Lekin bu faqat vaqtinchalik yechim. Elektrni sotib olish besh kun davom etadi. Shuning uchun uzoq muddatli yechim ham kerak.',
        'Endi yangi quyosh elektr stansiyasini quramiz. Bu byudjetdan mablag‘ talab qiladi, lekin shaharga qo‘shimcha elektr quvvati beradi.',
        'Pastdagi oynada qarorimizdan oldingi va keyingi holatni taqqoslash mumkin. Ko‘rsatkichlarning o‘zgarishi ham aynan simulyatsiya natijasida hisoblangan.',
        'Boshqa variantni tanlaganimizda, shahar holati ham boshqacha bo‘lishi mumkin edi.',
      ],
      short: 'Uchta yo‘l bor: elektr sotib olish, navbatma-navbat o‘chirish yoki kutish. Men elektr sotib olishni tanlayman — tanqislik yo‘qoladi. Keyin uzoq muddatli yechim sifatida quyosh stansiyasi quriladi.',
      screen: 'Uchta variant → birinchi variant tanlanadi → ikki kun → quyosh stansiyasi quriladi → ikki kun → oldin va keyin taqqoslash.',
      demos: '3 ta variant belgilanadi → 1-variant qo‘llanadi → 2 kun → quyosh stansiyasi quriladi → 2 kun → oldin va keyin taqqoslash.',
      advance: '«...boshqacha bo‘lishi mumkin edi» deganingizdan keyin o‘ting.',
    },
    {
      id: 'summary',
      title: 'XULOSA',
      paras: [
        'Xo‘sh, bugungi simulyatsiyamizdan qanday xulosa chiqarish mumkin?',
        'Birinchidan, aholi ko‘payishi bilan elektr va suvga bo‘lgan talab ham ortadi.',
        'Ikkinchidan, elektr ta’minotidagi muammo boshqa tizimlarga ham ta’sir qiladi.',
        'Uchinchidan, to‘g‘ri qarorlar yordamida shaharni yana barqaror holatga qaytarish mumkin.',
        'Ekranda shaharning boshlang‘ich va hozirgi holati taqqoslangan. Shuningdek, simulyatsiya davomida sodir bo‘lgan muhim voqealarni ham ko‘rishingiz mumkin.',
        'Albatta, NEXUS haqiqiy shaharni to‘liq aks ettirmaydi. Bu — shahar hayotining soddalashtirilgan modeli.',
        'Lekin u bitta muhim narsani ko‘rsatadi: shahardagi hech bir tizim alohida ishlamaydi. Har bir qarorning o‘z oqibati bor.',
        'NEXUS loyiham bilan tanishganingiz uchun rahmat! E’tiboringiz uchun katta rahmat.',
      ],
      short: 'Biz ko‘rdik: aholi o‘sishi talabni oshiradi, elektr tanqisligi suvga ham ta’sir qiladi, to‘g‘ri qaror esa shaharni tiklaydi. Shaharda hech bir tizim alohida ishlamaydi. E’tiboringiz uchun rahmat!',
      screen: 'Yakuniy statistika → boshlang‘ich va hozirgi holat → muhim voqealar → yakunlovchi ekran.',
      demos: 'Yakuniy statistika → yakunlovchi ekran.',
      advance: 'Bu oxirgi bob. Savollarga o‘tishingiz mumkin. Taqdimotdan chiqish uchun Esc tugmasini bosing.',
    },
  ];

  const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

  for (const c of chapters) {
    let t = 0;
    c.starts = c.paras.map((p) => { const s = t; t += words(p) / WPS + GAP; return s; });
    c.dur = Math.round(t);
  }

  function at(ci, p, word) {
    const c = chapters[ci];
    let t = c.starts[p] || 0;
    if (word) {
      const i = c.paras[p].indexOf(word);
      if (i > 0) t += words(c.paras[p].slice(0, i)) / WPS;
    }
    return t;
  }

  function paraAt(ci, time) {
    const s = chapters[ci].starts;
    let i = 0;
    while (i + 1 < s.length && time >= s[i + 1]) i++;
    return i;
  }

  const total = chapters.reduce((a, c) => a + c.dur, 0);

  return { chapters, at, paraAt, total, words };
})();
