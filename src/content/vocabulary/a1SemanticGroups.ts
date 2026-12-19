/**
 * Words a learner could plausibly confuse. Session decoys are drawn from the
 * same group first, so telling them apart takes knowing the word.
 */
const GROUPS: Record<string, string> = {
  pronouns: "I|you|he|she|we|they",
  family: "family|mother|father|parent|brother|sister|son|daughter|husband|wife|child|baby",
  persons: "person|people|man|woman|boy|girl|adult|friend|neighbor|guest|visitor",
  roles: "teacher|student|doctor|worker|member|team|group|class",
  periods: "day|week|month|year|hour|minute|time",
  dayParts: "morning|afternoon|evening|night",
  whenever: "today|tomorrow|yesterday|now|later|early|late",
  meals: "breakfast|lunch|dinner|snack",
  study: "school|lesson|homework|book|page|pen|paper|question|answer|story|idea|work",
  devices: "bag|phone|computer|music|movie|game|picture",
  house: "home|house|room|door|window|wall|floor|kitchen|bathroom|garden",
  furniture: "table|chair|bed",
  cityPlaces: "street|road|city|town|village|shop|market|bank|park|station|address|place|map",
  transport: "bus|train|car|bike|taxi|ticket",
  direction: "left|right|near|far|here|there|open|closed",
  drinks: "water|tea|coffee|milk|juice",
  dishes: "bread|rice|pasta|soup|salad|meat|fish|egg|cheese|cake|sugar|salt",
  produce: "fruit|apple|banana|orange|lemon|vegetable|potato|tomato",
  tableware: "bottle|cup|plate|spoon|fork|menu|restaurant|cafe",
  appetite: "hungry|thirsty|delicious|hot|cold|fresh|warm|cool",
  sky: "sun|moon|star|sky|cloud|rain|snow|wind|weather",
  land: "tree|leaf|flower|seed|grass|soil|river|sea|mountain|forest",
  animals: "animal|dog|cat|bird|horse|cow|sheep",
  colors: "green|blue|red|yellow|white|black|brown",
  bodyParts: "body|head|face|eye|ear|nose|mouth|hand|arm|leg|foot|heart",
  medical: "health|medicine|hospital|pain|exercise|sleep|rest",
  moods: "happy|sad|tired|angry|afraid|calm|quiet|busy|ready",
  condition: "well|sick|strong|weak|careful|safe|healthy|fine",
  feelings: "help|smile|love|hope",
  motion: "go|come|walk|run|sit|stand|play",
  handling: "have|do|make|get|take|give|put|keep|use|find|unlock|close",
  mind: "be|know|think|want|need|like|enjoy|learn|teach|study",
  senses: "look|see|watch|hear|listen|say|speak|ask|tell|read|write",
  size: "big|small|long|short|full|empty",
  quality: "new|old|good|bad|easy|difficult|fast|slow|young|cheap|expensive|important|different|same",
  surface: "beautiful|clean|dry|wet|bright",
  amount: "many|few|more|less|all|every|some|other",
  order: "first|last",
  numbers: "one|two|three|four|five|six|seven|eight|nine|ten",
};

const BY_WORD = new Map(
  Object.entries(GROUPS).flatMap(([group, words]) => words.split("|").map((word) => [word, group] as const))
);

export function a1SemanticGroup(word: string): string | undefined {
  return BY_WORD.get(word);
}
