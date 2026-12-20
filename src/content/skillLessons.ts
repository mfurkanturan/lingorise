import type { Lesson, LessonQuestion, LessonText, SkillLessonLevel, SkillMode } from "../domain/models/lessons";
import { grammarSteps } from "./grammarSteps";

const t = (tr: string, en: string): LessonText => ({ tr, en });
const english = (value: string) => t(value, value);
function question(prompt: LessonText, options: (string | LessonText)[], answer: number, reason: LessonText): LessonQuestion {
  return { prompt, options: options.map(option => typeof option === "string" ? english(option) : option), answer, reason };
}

export const skillLessons: Record<SkillLessonLevel, Record<SkillMode, Lesson[]>> = {
  A1: {
    grammar: [
      {
        guided: grammarSteps.be,
        title: t("Kendini tanıtmak · am, is, are", "Introducing yourself · am, is, are"),
        introduction: t("İngilizcede kim olduğunu, nerede olduğunu veya nasıl hissettiğini anlatırken özneye göre fiil seçersin. I ile am, he/she/it ile is, you/we/they ile are kullan.", "To say who someone is, where they are or how they feel, match the verb to the subject. Use am with I, is with he/she/it and are with you/we/they."),
        examples: ["I am a student. · Ben öğrenciyim.", "Mina is at school. · Mina okulda.", "We are tired. · Yorgunuz."],
        examplesEn: ["I am a student. · Use am to say who you are.","Mina is at school. · Use is to say where Mina is.","We are tired. · Use are to describe how we feel."],
        questions: [
          question(t("İki arkadaşını tanıtıyorsun. Hangi cümleyi söylersin?", "You are introducing two friends. What do you say?"), ["They is my friends.", "They are my friends.", "They be my friends.", "They am my friends."], 1, t("They çoğul bir özne olduğu için are kullanılır.", "They takes are because it is plural.")),
          question(t("I ___ at home. Eksik fiili seç.", "I ___ at home. Choose the missing verb."), ["are", "is", "be", "am"], 3, t("Konuşan kişi kendinden söz ediyor. I ile am kullanılır.", "The speaker is talking about themself. I takes am.")),
        ],
      },
      {
        guided: grammarSteps.routines,
        title: t("Günlük alışkanlıklar", "Everyday routines"),
        introduction: t("Düzenli yaptığın şeyler için geniş zaman kullanılır. I ve we ile fiil yalın kalır. He ve she ile çoğu fiil -s alır. Sonu -ch ile biten watch ise watches olur.", "Use the present simple for routines. Use the base verb with I and we. With he or she, most verbs take -s. Watch ends in -ch, so it becomes watches."),
        examples: ["I walk to school. · Okula yürürüm.", "She walks to school. · O okula yürür.", "He watches TV. · O televizyon izler."],
        examplesEn: ["I walk to school. · Use the base verb after I.","She walks to school. · Add -s after she.","He watches TV. · Add -es to watch after he."],
        questions: [
          question(t("“Ben yürürüm” yerine “Ada yürür” de.", "Change “I walk” to a sentence about Ada."), ["Ada walks.", "Ada walkes.", "Ada walking.", "Ada walk."], 0, t("Ada tek bir kişiyi anlatır. Walk fiili walks olur.", "Ada is one person, so walk becomes walks.")),
          question(t("Her akşam yapılan bir alışkanlığı seç.", "Choose the sentence describing a regular evening habit."), ["He watch TV every evening.", "He watchs TV every evening.", "He watches TV every evening.", "He watching TV every evening."], 2, t("He ile watch fiili -es alır.", "Watch takes -es after he.")),
        ],
      },
    ],
    listening: [
      {
        title: t("Parkta öğle yemeği", "Lunch in the park"),
        introduction: t("Mina'nın buluşma planını dinle. Kimin ne getirdiğine dikkat et.", "Listen to Mina’s lunch plans. Notice who brings what."),
        passage: "I meet my brother in the park at one. He brings bread and cheese. I bring two apples. We sit under a tree and eat together.",
        clues: ["I meet my brother in the park at one.", "We sit under a tree and eat together."],
        questions: [
          question(t("Mina meyveyi kiminle paylaşıyor?", "Who does Mina share the fruit with?"), [t("Arkadaşıyla", "Her friend"), t("Annesiyle", "Her mother"), t("Kız kardeşiyle", "Her sister"), t("Erkek kardeşiyle", "Her brother")], 3, t("Mina iki elma getiriyor ve parkta erkek kardeşiyle yemek yiyor.", "Mina brings two apples and eats with her brother.")),
          question(t("Bu buluşma için hangisine ihtiyaçları yok?", "What can they do without at this meeting?"), [t("Buluşacak bir yer", "A meeting place"), t("Restoranda bir masa", "A restaurant table"), t("Yiyecek", "Food"), t("Oturacak bir yer", "A place to sit")], 1, t("Yiyeceklerini yanlarında getirip ağacın altında oturuyorlar.", "They bring their own food and sit under a tree.")),
        ],
      },
      {
        title: t("Okul yolunda", "On the way to school"),
        introduction: t("Leo'nun sabahını dinle. Bugün neyin değiştiğini düşün.", "Listen to Leo’s morning. Think about what changes today."),
        passage: "I usually walk to school with Ben. Today it is raining. My father takes us in his car. Ben sits next to me.",
        clues: ["My father takes us in his car.", "Today it is raining."],
        questions: [
          question(t("Leo bugün okula nasıl gidiyor?", "How does Leo get to school today?"), [t("Yürüyerek", "On foot"), t("Bisikletle", "By bike"), t("Arabayla", "By car"), t("Otobüsle", "By bus")], 2, t("Babası iki çocuğu arabasına alıyor.", "His father gives both children a ride.")),
          question(t("Hangi durum planı değiştirmiş olabilir?", "What most likely changes the plan?"), [t("Yağmur yağması", "The rain"), t("Ben'in gecikmesi", "Ben being late"), t("Okulun kapanması", "The school closing"), t("Arabanın bozulması", "The car breaking down")], 0, t("Leo genelde yürüyor. Bugün yağmur yağdığını söyledikten sonra araba yolculuğunu anlatıyor.", "Leo usually walks. He mentions the rain just before explaining the car ride.")),
        ],
      },
    ],
  },
  A2: {
    grammar: [
      {
        guided: grammarSteps.past,
        title: t("Geçmişte ne oldu?", "What happened?"),
        introduction: t("Bitmiş bir olayı anlatırken fiilin geçmiş biçimini kullan. Düzenli fiiller -ed alır. Go gibi düzensiz fiillerin ayrı biçimi vardır. Olumsuz cümlede didn’t geçmiş zamanı taşır ve ardından yalın fiil gelir.", "Use the past simple for a finished event. Regular verbs take -ed. Irregular verbs like go have their own past forms. In a negative sentence, didn’t carries the past tense, so use the base verb after it."),
        examples: ["We visited Izmir. · İzmir’i ziyaret ettik.", "She went home. · Eve gitti.", "She didn’t go home. · Eve gitmedi."],
        examplesEn: ["We visited Izmir. · Add -ed to visit.","She went home. · Went is the past of go.","She didn’t go home. · Use go after didn’t."],
        questions: [
          question(t("Dün biten bir yolculuğu anlat.", "Describe a trip that finished yesterday."), ["We goed yesterday.", "We go yesterday.", "We going yesterday.", "We went yesterday."], 3, t("Dünkü olay bitmiş. Go fiilinin geçmiş biçimi went.", "Yesterday’s trip is over. The past form of go is went.")),
          question(t("“They visited us” cümlesini olumsuz yap.", "Make “They visited us” negative."), ["They didn’t visit us.", "They didn’t visited us.", "They not visited us.", "They don’t visited us."], 0, t("Didn’t zaten geçmiş zamanı gösterir. Visit yalın kalır.", "Didn’t already marks the past. Visit stays in its base form.")),
        ],
      },
      {
        guided: grammarSteps.comparisons,
        title: t("İki şeyi karşılaştırmak", "Comparing two things"),
        introduction: t("İki şeyi karşılaştırırken kısa sıfatlara genellikle -er eklenir. Busy gibi ünsüz + y ile bitenlerde y, i olur. Expensive gibi uzun sıfatların önüne more gelir. İkinci şeyi than ile tanıt.", "To compare two things, usually add -er to short adjectives. With a consonant plus y, as in busy, change y to i. Put more before longer adjectives like expensive. Introduce the second thing with than."),
        examples: ["The bus is slower than the train. · Otobüs trenden daha yavaş.", "This shop is busier. · Bu dükkân daha yoğun."],
        examplesEn: ["The bus is slower than the train. · Use than to introduce the second thing.","This shop is busier. · Change the y in busy to i before adding -er."],
        questions: [
          question(t("İki bileti fiyatlarına göre karşılaştır.", "Compare the prices of two tickets."), ["This ticket is expensiver.", "This ticket is more expensive than that one.", "This ticket is expensive than that one.", "This ticket is most expensive than that one."], 1, t("Expensive ile more kullanılır. Than ikinci bileti gösterir.", "Expensive takes more. Than introduces the other ticket.")),
          question(t("The market is ___ on Saturdays. Daha yoğun olduğunu anlat.", "The market is ___ on Saturdays. Say that it gets busier."), ["more busier", "busy than", "busier", "busyer"], 2, t("Busy kelimesinde y, -er önünde i olur.", "Busy changes its y to i before -er.")),
        ],
      },
    ],
    listening: [
      {
        title: t("Kaçan tren", "The missed train"),
        introduction: t("Bir yolcunun sesli mesajını dinle. Yeni planın nasıl oluştuğunu takip et.", "Listen to a traveller’s voice message. Follow how the new plan takes shape."),
        passage: "I got to the station at nine, but my train had already left. The next train leaves at ten. I called my sister and asked her to meet me an hour later. Now I am having tea near the ticket office.",
        clues: ["I called my sister and asked her to meet me an hour later.", "The next train leaves at ten."],
        questions: [
          question(t("Yolcu kız kardeşini neden arıyor?", "Why does the traveller call her sister?"), [t("Bilet parası istemek için", "To ask for ticket money"), t("Buluşmayı ertelemek için", "To move their meeting later"), t("Buluşmayı iptal etmek için", "To cancel their meeting"), t("Çay siparişi vermek için", "To order tea")], 1, t("Treni kaçırdığı için bir saat sonra buluşmak istiyor.", "She missed her train and asks to meet an hour later.")),
          question(t("Çayını bitirince en olası sonraki adımı ne?", "What is she most likely to do after tea?"), [t("Eve yürümek", "Walk home"), t("İstasyondan taksiyle ayrılmak", "Leave by taxi"), t("Otobüse binmek", "Take a bus"), t("Sonraki trene binmek", "Catch the next train")], 3, t("Sonraki trenin saatini biliyor ve gişenin yanında bekliyor.", "She knows the next departure time and is waiting near the ticket office.")),
        ],
      },
      {
        title: t("Kütüphanede bir not", "A note at the library"),
        introduction: t("Sam'in öğleden sonraki planını dinle. Kararının nedenini bul.", "Listen to Sam’s afternoon plan. Work out the reason for his decision."),
        passage: "Sam wanted a quiet place to study for his test. At the library, a sign said the reading room was closed until three. He took his books to a small café across the street. He planned to return when the room opened.",
        clues: ["At the library, a sign said the reading room was closed until three.", "He planned to return when the room opened."],
        questions: [
          question(t("Sam kafeye neden gidiyor?", "Why does Sam go to the café?"), [t("Okuma salonu henüz kapalı", "The reading room is still closed"), t("Kütüphane çok gürültülü", "The library is too noisy"), t("Sınav kafede yapılacak", "The test is at the café"), t("Kitaplarını orada unutmuş", "He left his books there")], 0, t("Tabelaya göre salon üçe kadar kapalı, bu yüzden geçici bir yer buluyor.", "The sign says the room is closed until three, so he finds a temporary place.")),
          question(t("Saat üçte Sam'i nerede görmeyi beklersin?", "Where would you expect to see Sam at three?"), [t("Evinde", "At home"), t("Kafede", "At the café"), t("Kütüphanede", "At the library"), t("Sınav salonunda", "In the exam hall")], 2, t("Okuma salonu açıldığında geri dönmeyi planlıyor.", "He plans to return when the reading room opens.")),
        ],
      },
    ],
  },
};
