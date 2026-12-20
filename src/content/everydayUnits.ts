import type { EverydayUnit, LessonText, ReadingNote } from "../domain/models/lessons";

const t = (tr: string, en: string): LessonText => ({ tr, en });
const same = (s: string) => t(s, s);
export const everydayUnits: EverydayUnit[] = [
  {
    id: "meet", title: t("Biriyle tanışıyorum", "Meeting someone"),
    words: ["name · isim", "from · -den / -dan", "student · öğrenci"],
    wordsEn: ["name · what people call you","from · showing where you come from","student · someone who studies"],
    wordCheck: { prompt: t("Birinin nereli olduğunu sorarken hangi kelime işe yarar?", "Which word helps you ask about someone's place of origin?"), options: ["student", "from", "name", "near"].map(same), answer: 1, reason: t("Where are you from? “Nerelisin?” demektir.", "Where are you from? asks about origin.") },
    rule: t("Kim olduğunu söylerken I am, karşındaki kişiyi anlatırken you are kullan. Evet/hayır sorusunda are başa geçer.", "Use I am to introduce yourself and you are to describe the listener. Move are before you in a yes/no question."),
    example: "You are a student. → Are you a student?",
    writing: { prompt: t("You are from Ankara. Bunu evet/hayır sorusuna çevir.", "Turn You are from Ankara into a yes/no question."), answers: ["Are you from Ankara"], hint: t("Are başa gelir, hemen ardından you gelir.", "Move are before you.") },
    review: { prompt: t("You are new here. Bunu evet/hayır sorusuna çevir.", "Turn You are new here into a yes/no question."), answers: ["Are you new here"], hint: t("Özne ve are yer değiştirir.", "Swap the subject and are.") },
    passage: "My name is Ada. I live in Leeds. Today I meet Ben at school. He moved here yesterday and asks me where the library is.",
    evidence: "He moved here yesterday and asks me where the library is.",
    listening: { prompt: t("Kim şehri henüz tanımıyor?", "Who is still getting to know the city?"), options: [same("Ben"), same("Ada"), same("Ada and Ben"), t("Hiçbiri", "Neither")], answer: 0, reason: t("Ben dün taşınmış ve kütüphanenin yolunu soruyor.", "Ben moved yesterday and asks for directions.") },
    document: "WELCOME CLUB\nNew students: meet Ada at the library.\nMonday · 12:30\nBring your student card.",
    reading: { prompt: t("Pazartesi buluşmaya giderken yanına ne almalısın?", "What should you take to Monday’s meeting?"), options: [t("Bir kitap","A book"), t("Kütüphane kartın", "Your library card"), t("Bir bilet","A ticket"), t("Öğrenci kartın","Your student card")], answer: 3, reason: t("Notun son satırında öğrenci kartını getirmen isteniyor.", "The last line asks you to bring your student card.") },
  },
  {
    id: "cafe", title: t("Kafede sipariş veriyorum", "Ordering at a café"),
    words: ["tea · çay", "cup · fincan", "please · lütfen"],
    wordsEn: ["tea · a drink made with leaves and hot water","cup · a small container for a drink","please · a word for asking politely"],
    wordCheck: { prompt: t("Siparişini kibarca bitiren kelimeyi bul.", "Which word makes a request polite?"), options: ["cup", "tea", "please", "sugar"].map(same), answer: 2, reason: t("A tea, please ifadesiyle kibarca çay istersin.", "A tea, please is a polite order.") },
    rule: t("Sipariş verirken I would like ile başla, ardından istediğin şeyi ekle. Konuşurken I would genellikle I’d olur.", "Start a polite order with I would like, followed by the item. In conversation I would often becomes I’d."),
    example: "I would like a coffee, please. → I’d like a coffee, please.",
    writing: { prompt: t("Örnekteki kahve yerine çay iste. Cümleni please ile bitir.", "Order a tea instead of a coffee. End with please."), answers: ["I'd like a tea please","I would like a tea please","I'd like tea please","I would like tea please","I would like a cup of tea please","I'd like a cup of tea please"], hint: t("I would like ile başla ve tea kullan.", "Start with I would like and use tea.") },
    review: { prompt: t("I would like kullanarak bir sandviç iste. Please ile bitir.", "Order a sandwich with I would like and finish with please."), answers: ["I would like a sandwich please","I'd like a sandwich please"], hint: t("Sandwich tekil ve sayılabilir. Önüne a getir.", "Use a before the singular noun sandwich.") },
    passage: "I stop at a café before work. I ask for a coffee, but the machine is broken. I order a tea instead. I take my drink to the office.",
    evidence: "I ask for a coffee, but the machine is broken. I order a tea instead.",
    listening: { prompt: t("Siparişi neden değişti?", "Why did the order change?"), options: [t("Kahve kalmamış", "The café is out of coffee"), t("Kahve makinesi bozuk","The coffee machine is broken"), t("Çay daha ucuz","Tea costs less"), t("İşe geç kaldı","The speaker is late")], answer: 1, reason: t("Makine çalışmadığı için kahve yerine çay istiyor.", "The machine is broken, so the speaker chooses tea.") },
    document: "STATION CAFÉ\nTea £2 · Coffee £3\nToast £3 · Sandwich £4",
    reading: { prompt: t("5 sterlinle hangi ikisini alabilirsin?", "Which pair can you buy for £5?"), options: [t("Kahve ve tost","Coffee and toast"), t("Kahve ve sandviç", "Coffee and a sandwich"), t("Çay ve sandviç","Tea and a sandwich"), t("Çay ve tost","Tea and toast")], answer: 3, reason: t("Çay £2, tost £3. Birlikte £5 tutuyor.", "Tea is £2 and toast is £3, for a total of £5.") },
  },
  {
    id: "directions", title: t("Yol soruyorum", "Asking for directions"),
    words: ["left · sol", "opposite · karşısında", "station · istasyon"],
    wordsEn: ["left · the other side from right","opposite · facing something across a space","station · a place where trains stop"],
    wordCheck: { prompt: t("Bir bina yolun diğer tarafındaysa hangi kelimeyi kullanırsın?", "Which word places a building across the road?"), options: ["opposite", "left", "station", "beside"].map(same), answer: 0, reason: t("Opposite the station, istasyonun karşısında demektir.", "Opposite the station means across from it.") },
    rule: t("Bir yerin nerede olduğunu sormak için Where is + yer adını kullan. Tek bir eczane, okul veya istasyon için is gelir.", "Ask for a location with Where is followed by the place. Use is for one pharmacy, school or station."),
    exampleEn: "Where is the station? → Where is the bank?",
    example: "Where is the station? · İstasyon nerede?",
    writing: { prompt: t("Örnekteki istasyon yerine eczanenin (the pharmacy) yerini sor.", "Use the example to ask for the pharmacy."), answers: ["Where is the pharmacy","Where's the pharmacy"], hint: t("Where is ile başla ve the pharmacy ekle.", "Start with Where is, then add the pharmacy.") },
    review: { prompt: t("Where kullanarak kütüphanenin (the library) yerini sor.", "Use where to ask for the library."), answers: ["Where is the library","Where's the library"], hint: t("Library tekil olduğu için is kullan.", "Library is singular, so use is.") },
    passage: "I am looking for the station. A woman tells me to walk past the school. She says the station is opposite the bank. I see the bank and cross the road.",
    evidence: "She says the station is opposite the bank. I see the bank and cross the road.",
    listening: { prompt: t("Anlatıcı bankayı görünce neden karşıya geçiyor?", "Why does the speaker cross the road at the bank?"), options: [t("Kafeye gitmek için", "To get to the café"), t("Okula girmek için","To enter the school"), t("İstasyona ulaşmak için","To reach the station"), t("Bankadan para almak için","To get cash")], answer: 2, reason: t("Aradığı istasyon bankanın karşısında.", "The station the speaker needs is opposite the bank.") },
    document: "CITY LIBRARY\nMain entrance closed today.\nPlease use the side door next to the café.\nOpen until 6 pm.",
    reading: { prompt: t("Saat dörtte gelen biri kütüphaneye nasıl girer?", "How can a visitor enter at four?"), options: [t("Kafenin yanındaki kapıdan","Through the door beside the café"), t("Ana girişten","Through the main entrance"), t("Arka kapıdan", "Through the back door"), t("Altıya kadar bekleyerek","By waiting until six")], answer: 0, reason: t("Kütüphane açık ama ana giriş kapalı. Not yan kapıyı gösteriyor.", "The library is open, but visitors must use the side entrance.") },
  },
];
export const readingNotes: ReadingNote[] = [
  {
    id: "a2-library-email", title: t("Kitap kulübünden e-posta", "An email from the book club"),
    document: "Hi everyone,\nWe usually meet in the library on Thursday. This week the library is closing early, so please meet at the café next door at six. Bring your book as usual.\nSee you there,\nRosa",
    question: t("Perşembe akşamı planında neyi değiştirmelisin?", "What should you change in your Thursday evening plans?"),
    options: [t("Götüreceğin kitabı", "The book you bring"), t("Buluşacağın yeri", "The meeting place"), t("Buluşma gününü", "The day you meet"), t("Buluşacağın kişileri", "The people you meet")],
    answer: 1, reason: t("Kütüphane erken kapanıyor. Kulüp aynı gün bu kez yan kafede buluşuyor.", "The library closes early, so the club meets at the café on the same day."),
  },
  {
    id: "a2-market-notice", title: t("Hafta sonu pazarı", "A weekend market notice"),
    document: "SATURDAY MARKET\nThe market opens at nine. Visitors arriving before ten can use the east gate. After ten, please enter through the west gate. Both gates close at four.",
    question: t("Cumartesi 11.30’da hangi kapıyı kullanırsın?", "Which gate should you use at 11:30 on Saturday?"),
    options: [t("Kuzey kapısı", "The north gate"), t("Doğu kapısı", "The east gate"), t("İkisinden biri", "Either gate"), t("Batı kapısı", "The west gate")], answer: 3,
    reason: t("Saat onu geçince ziyaretçiler batı kapısından girer.", "After ten, visitors enter through the west gate."),
  },
];
