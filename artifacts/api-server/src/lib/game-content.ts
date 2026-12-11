export type GameDifficulty = "easy" | "medium" | "hard";

export type GameClue = {
  title: string;
  symbol: string;
  description: string;
};

export type GamePuzzle = {
  answers: string[];
  clues: [GameClue, GameClue, GameClue];
};

export type GamePack = {
  difficulty: GameDifficulty;
  pack: number;
  title: string;
  puzzles: GamePuzzle[];
};

const clueDescriptions = [
  "ركّز على شكل هذه الإشارة، ثم قارنها بأدلة فريقك.",
  "قد تحمل هذه الصورة جزءًا من الفكرة المشتركة.",
  "اسأل زملاءك: ما الرابط بين هذه الإشارة وما لديهم؟",
];

function symbolForHint(hint: string): string {
  const rules: Array<[RegExp, string]> = [
    [/قطة|كلب|أسد|أرنب|ثعلب|حصان|فيل|زرافة|قرد|دجاج|جمل|ضفدع|بقرة|ذئب|حيوان/, "PawPrint"],
    [/طائر|بومة|صقر|نسر|ريش|عصفور/, "Bird"],
    [/سمك|سمكة|دلفين|بحر|موج|نهر|ماء|قارب/, "Waves"],
    [/تفاح|فاكهة|برتقال|موز|عنب|تمر|توت|ليمون|بطيخ|رمان|فراولة|خوخ|أناناس|مانجو|كيوي|مشمش|كرز|تين|كمثرى|شمام/, "Apple"],
    [/كتاب|قراءة|قصة|قصيدة|مكتبة|رواية|مجلة|صفحة|كاتب/, "BookOpen"],
    [/قلم|مدرسة|تعليم|دفتر|اختبار|درس|مسطرة|طبشور/, "Pencil"],
    [/كرة|ملعب|رياضة|لاعب|هدف|صافرة|مضرب|سباق|قفاز ملاكمة/, "CircleDot"],
    [/نجم|فضاء|كوكب|مجرة|قمر|فلك|مدار/, "Orbit"],
    [/قهوة|مطبخ|قدر|طاهي|وصفة|فرن|خبز|طعام|مائدة|ملعقة|شوكة/, "CookingPot"],
    [/سفر|طائرة|رحلة|مطار|جواز|قطار|تذكرة|حقيبة سفر/, "Plane"],
    [/زهرة|شجرة|بذرة|ورقة|غابة|نبات|حديقة|عشب/, "Flower2"],
    [/مدينة|خريطة|دولة|قارة|طريق|جسر|جبل|صحراء|جزيرة/, "Map"],
    [/تقنية|حاسوب|جهاز|هاتف|شبكة|رقمي|برمجة|روبوت|بطارية/, "Cpu"],
    [/موسيقى|لحن|نغمة|غيتار|طبلة|صوت|أغنية|بيانو/, "Music2"],
    [/مطر|سحاب|طقس|عاصفة|رياح|ثلج|شتاء/, "CloudRain"],
    [/وقت|ساعة|زمن|تقويم|دقيقة|ثانية/, "Clock3"],
    [/طبيب|ممرض|دواء|مستشفى|مرض|عيادة|طبيب أسنان/, "Stethoscope"],
    [/بناء|طوب|مطرقة|معمار|مبنى|مسمار|خوذة/, "Hammer"],
    [/رسم|فن|لوحة|لون|فرشاة|نحت|مسرح|ممثل/, "Palette"],
    [/باب|قفل|منزل|غرفة|نافذة|سرير|كرسي|مصباح|مرآة/, "House"],
    [/ضوء|كهرباء|طاقة|مصباح|شمس|شمعة/, "Lightbulb"],
    [/تاريخ|ملك|حضارة|حصن|جيش|معركة|آثار/, "Landmark"],
    [/مجهر|خلية|ذرة|تجربة|مختبر|كيمياء|جاذبية|مغناطيس/, "Microscope"],
    [/رقم|رياضيات|زاوية|معادلة|هندسة|جمع|قسمة/, "Sigma"],
    [/ملابس|قماش|خياط|معطف|حذاء|قبعة/, "Shirt"],
  ];
  return rules.find(([pattern]) => pattern.test(hint))?.[1] ?? "Puzzle";
}

export function makePack(
  difficulty: GameDifficulty,
  pack: number,
  title: string,
  rows: string[],
): GamePack {
  if (rows.length !== 20) {
    throw new Error(`${difficulty} pack ${pack} must contain exactly 20 puzzles`);
  }

  const puzzles = rows.map((row, rowIndex) => {
    const [answerField, first, second, third] = row.split("|");
    if (!answerField || !first || !second || !third) {
      throw new Error(`Invalid puzzle row in ${difficulty} pack ${pack}: ${row}`);
    }

    const answers = answerField.split("~").flatMap((answer) => {
      const trimmed = answer.trim();
      const withoutArticle = trimmed.replace(/^ال/, "");
      return withoutArticle === trimmed ? [trimmed] : [trimmed, withoutArticle];
    });
    const clues = [first, second, third].map((hint, seat) => ({
      title: hint,
      symbol: symbolForHint(hint),
      description: clueDescriptions[(rowIndex + seat) % clueDescriptions.length],
    })) as GamePuzzle["clues"];

    return { answers, clues };
  });

  return { difficulty, pack, title, puzzles };
}
