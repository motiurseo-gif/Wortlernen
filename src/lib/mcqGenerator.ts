import { ExamDifficulty, VocabularyWord } from '../types';

export type McqBroadCategory =
  | 'TIME'
  | 'FAMILY'
  | 'FOOD_DRINK'
  | 'ANIMAL'
  | 'PROFESSION'
  | 'COLOR'
  | 'BODY_PART'
  | 'HOUSEHOLD'
  | 'PLACE'
  | 'CLOTHING'
  | 'TRANSPORT'
  | 'NATURE'
  | 'NUMBER'
  | 'PHRASE'
  | 'VERB'
  | 'ADJECTIVE'
  | 'GENERAL';

export type McqSubCategory =
  | 'WEEKDAY'
  | 'MONTH'
  | 'SEASON'
  | 'TIME_OF_DAY'
  | 'TIME_UNIT'
  | 'FAMILY_CLOSE'
  | 'FAMILY_EXTENDED'
  | 'FRUIT'
  | 'VEGETABLE'
  | 'FOOD'
  | 'DRINK'
  | 'ANIMAL_DOMESTIC'
  | 'ANIMAL_WILD'
  | 'PROFESSION'
  | 'COLOR'
  | 'BODY_HEAD'
  | 'BODY_LIMB'
  | 'HOUSEHOLD_FURNITURE'
  | 'HOUSEHOLD_KITCHEN'
  | 'ROOM_PLACE'
  | 'CLOTHING'
  | 'TRANSPORT'
  | 'WEATHER_NATURE'
  | 'NUMBER'
  | 'GREETING_PHRASE'
  | 'VERB_COGNITIVE'
  | 'VERB_COMM'
  | 'VERB_MOVE'
  | 'VERB_DAILY'
  | 'ADJECTIVE_QUALITY'
  | 'ADJECTIVE_SIZE_SPEED'
  | 'ADJECTIVE_FEELING'
  | 'GENERAL_NOUN'
  | 'GENERAL_VERB'
  | 'GENERAL_ADJECTIVE'
  | 'GENERAL_PHRASE'
  | 'GENERAL';

export type WordPos = 'NOMEN' | 'VERB' | 'ADJEKTIV' | 'PHRASE' | 'OTHER';

interface LexiconEntry {
  german: string;
  bengali: string;
  subCategory: McqSubCategory;
  broadCategory: McqBroadCategory;
  pos: WordPos;
  clusterRank: number;
  aliasesDe?: string[];
  aliasesBn?: string[];
}

export interface WordClassification {
  subCategory: McqSubCategory;
  broadCategory: McqBroadCategory;
  pos: WordPos;
  article: string | null;
  coreGerman: string;
  clusterRank: number | null;
}

const RAW_LEXICON: LexiconEntry[] = [
  // 1. WEEKDAY (সপ্তাহের দিন)
  { german: 'der Montag', bengali: 'সোমবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Dienstag', bengali: 'মঙ্গলবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Mittwoch', bengali: 'বুধবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Donnerstag', bengali: 'বৃহস্পতিবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 4 },
  { german: 'der Freitag', bengali: 'শুক্রবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Samstag', bengali: 'শনিবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 6, aliasesDe: ['der Sonnabend', 'Sonnabend'] },
  { german: 'der Sonntag', bengali: 'রবিবার', subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 7 },

  // 2. MONTH (মাস)
  { german: 'der Januar', bengali: 'জানুয়ারি', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 1, aliasesDe: ['Jänner'], aliasesBn: ['জানুয়ারি'] },
  { german: 'der Februar', bengali: 'ফেব্রুয়ারি', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 2, aliasesBn: ['ফেব্রুয়ারি'] },
  { german: 'der März', bengali: 'মার্চ', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der April', bengali: 'এপ্রিল', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 4 },
  { german: 'der Mai', bengali: 'মে', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Juni', bengali: 'জুন', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Juli', bengali: 'জুলাই', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der August', bengali: 'আগস্ট', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der September', bengali: 'সেপ্টেম্বর', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Oktober', bengali: 'অক্টোবর', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der November', bengali: 'নভেম্বর', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 11 },
  { german: 'der Dezember', bengali: 'ডিসেম্বর', subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 12 },

  // 3. SEASON (ঋতু)
  { german: 'der Frühling', bengali: 'বসন্তকাল', subCategory: 'SEASON', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['বসন্ত'] },
  { german: 'der Sommer', bengali: 'গ্রীষ্মকাল', subCategory: 'SEASON', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 2, aliasesBn: ['গ্রীষ্ম'] },
  { german: 'der Herbst', bengali: 'শরৎকাল', subCategory: 'SEASON', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['শরৎ'] },
  { german: 'der Winter', bengali: 'শীতকাল', subCategory: 'SEASON', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 4, aliasesBn: ['শীত'] },

  // 4. TIME_OF_DAY (দিনের সময়)
  { german: 'der Morgen', bengali: 'সকাল', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Vormittag', bengali: 'পূর্বাহ্ণ', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Mittag', bengali: 'দুপুর', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Nachmittag', bengali: 'বিকাল', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 4, aliasesBn: ['বিকেল'] },
  { german: 'der Abend', bengali: 'সন্ধ্যা', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 5 },
  { german: 'die Nacht', bengali: 'রাত', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 6, aliasesBn: ['রাত্রি'] },
  { german: 'heute', bengali: 'আজ', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'OTHER', clusterRank: 10 },
  { german: 'morgen', bengali: 'আগামীকাল', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'OTHER', clusterRank: 11 },
  { german: 'gestern', bengali: 'গতকাল', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'OTHER', clusterRank: 12 },
  { german: 'übermorgen', bengali: 'আগামী পরশু', subCategory: 'TIME_OF_DAY', broadCategory: 'TIME', pos: 'OTHER', clusterRank: 13, aliasesBn: ['পরশু'] },

  // 5. TIME_UNIT (সময়ের একক)
  { german: 'die Sekunde', bengali: 'সেকেন্ড', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 1 },
  { german: 'die Minute', bengali: 'মিনিট', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 2 },
  { german: 'die Stunde', bengali: 'ঘণ্টা', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Tag', bengali: 'দিন', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Woche', bengali: 'সপ্তাহ', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Monat', bengali: 'মাস', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Jahr', bengali: 'বছর', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 7 },
  { german: 'das Wochenende', bengali: 'সপ্তাহান্ত', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 8 },

  // 6. FAMILY_CLOSE (পরিবারের নিকট সদস্য)
  { german: 'der Vater', bengali: 'বাবা', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 1, aliasesDe: ['Papa'], aliasesBn: ['পিতা'] },
  { german: 'die Mutter', bengali: 'মা', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 2, aliasesDe: ['Mama'], aliasesBn: ['মাতা'] },
  { german: 'der Bruder', bengali: 'ভাই', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 3 },
  { german: 'die Schwester', bengali: 'বোন', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 4 },
  { german: 'der Sohn', bengali: 'ছেলে', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 5, aliasesBn: ['পুত্র'] },
  { german: 'die Tochter', bengali: 'মেয়ে', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 6, aliasesBn: ['কন্যা', 'মেয়ে'] },
  { german: 'der Ehemann', bengali: 'স্বামী', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 7, aliasesDe: ['der Mann'] },
  { german: 'die Ehefrau', bengali: 'স্ত্রী', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 8, aliasesDe: ['die Frau'] },
  { german: 'das Kind', bengali: 'শিশু', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 9, aliasesBn: ['সন্তান', 'বাচ্চা'] },
  { german: 'die Eltern', bengali: 'মা-বাবা', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 10, aliasesBn: ['পিতা-মাতা'] },
  { german: 'die Geschwister', bengali: 'ভাই-বোন', subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 11 },

  // 7. FAMILY_EXTENDED (পরিবারের অন্যান্য সদস্য)
  { german: 'der Großvater', bengali: 'দাদা', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 1, aliasesDe: ['der Opa', 'Opa'], aliasesBn: ['নানা', 'দাদু'] },
  { german: 'die Großmutter', bengali: 'দাদি', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 2, aliasesDe: ['die Oma', 'Oma'], aliasesBn: ['নানি', 'দিদা'] },
  { german: 'der Onkel', bengali: 'চাচা', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['মামা', 'খালু', 'ফুপা'] },
  { german: 'die Tante', bengali: 'খালা', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 4, aliasesBn: ['ফুপু', 'চাচি', 'মামি'] },
  { german: 'der Cousin', bengali: 'চাচাতো ভাই', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 5, aliasesBn: ['মামাতো ভাই'] },
  { german: 'die Cousine', bengali: 'চাচাতো বোন', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 6, aliasesBn: ['মামাতো বোন'] },
  { german: 'der Neffe', bengali: 'ভাইপো', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 7, aliasesBn: ['ভাগ্নে'] },
  { german: 'die Nichte', bengali: 'ভাইঝি', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 8, aliasesBn: ['ভাগ্নি'] },
  { german: 'der Enkel', bengali: 'নাতি', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 9 },
  { german: 'die Enkelin', bengali: 'নাতনি', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 10 },

  // 8. FRUIT (ফলমূল)
  { german: 'der Apfel', bengali: 'আপেল', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 1 },
  { german: 'die Banane', bengali: 'কলা', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 2 },
  { german: 'die Orange', bengali: 'কমলা', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['কমলালেবু'] },
  { german: 'die Birne', bengali: 'নাশপাতি', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Traube', bengali: 'আঙুর', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 5, aliasesDe: ['die Weintraube'] },
  { german: 'die Erdbeere', bengali: 'স্ট্রবেরি', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 6 },
  { german: 'die Kirsche', bengali: 'চেরি', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Zitrone', bengali: 'লেবু', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Mango', bengali: 'আম', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 9 },
  { german: 'die Ananas', bengali: 'আনারস', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 10 },
  { german: 'die Melone', bengali: 'তরমুজ', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 11, aliasesDe: ['die Wassermelone'] },
  { german: 'der Pfirsich', bengali: 'পিচ ফল', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 12 },
  { german: 'die Pflaume', bengali: 'আলুবোখারা', subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 13 },

  // 9. VEGETABLE (শাকসবজি)
  { german: 'die Kartoffel', bengali: 'আলু', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 1 },
  { german: 'die Tomate', bengali: 'টমেটো', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 2 },
  { german: 'die Zwiebel', bengali: 'পেঁয়াজ', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['পেঁয়াজ'] },
  { german: 'die Karotte', bengali: 'গাজর', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 4, aliasesDe: ['die Möhre'] },
  { german: 'die Gurke', bengali: 'শসা', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Salat', bengali: 'সালাদ', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Knoblauch', bengali: 'রসুন', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Kohl', bengali: 'বাঁধাকপি', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Spinat', bengali: 'পালং শাক', subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 9 },

  // 10. FOOD (খাবার)
  { german: 'das Brot', bengali: 'রুটি', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 1 },
  { german: 'das Brötchen', bengali: 'বনরুটি', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Käse', bengali: 'পনির', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 3 },
  { german: 'die Butter', bengali: 'মাখন', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Ei', bengali: 'ডিম', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 5 },
  { german: 'das Fleisch', bengali: 'মাংস', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Reis', bengali: 'ভাত', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 7, aliasesBn: ['চাল'] },
  { german: 'die Suppe', bengali: 'স্যুপ', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Kuchen', bengali: 'কেক', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Zucker', bengali: 'চিনি', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 10 },
  { german: 'das Salz', bengali: 'লবণ', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 11 },
  { german: 'der Honig', bengali: 'মধু', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 12 },
  { german: 'die Nudeln', bengali: 'নুডলস', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 13 },
  { german: 'das Frühstück', bengali: 'সকালের নাশতা', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 14 },
  { german: 'das Mittagessen', bengali: 'দুপুরের খাবার', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 15 },
  { german: 'das Abendessen', bengali: 'রাতের খাবার', subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 16 },

  // 11. DRINK (পানীয়)
  { german: 'das Wasser', bengali: 'পানি', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['জল'] },
  { german: 'die Milch', bengali: 'দুধ', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Kaffee', bengali: 'কফি', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Tee', bengali: 'চা', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 4 },
  { german: 'der Saft', bengali: 'জুস', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 5, aliasesDe: ['der Orangensaft', 'der Apfelsaft'], aliasesBn: ['ফলের রস'] },
  { german: 'die Limonade', bengali: 'শরবত', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Bier', bengali: 'বিয়ার', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Wein', bengali: 'ওয়াইন', subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', clusterRank: 8 },

  // 12. ANIMAL_DOMESTIC (গৃহপালিত পশুপাখি)
  { german: 'der Hund', bengali: 'কুকুর', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 1 },
  { german: 'die Katze', bengali: 'বিড়াল', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 2, aliasesBn: ['বিড়াল'] },
  { german: 'das Pferd', bengali: 'ঘোড়া', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['ঘোড়া'] },
  { german: 'die Kuh', bengali: 'গরু', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Schaf', bengali: 'ভেড়া', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 5, aliasesBn: ['ভেড়া'] },
  { german: 'die Ziege', bengali: 'ছাগল', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Huhn', bengali: 'মুরগি', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Ente', bengali: 'হাঁস', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 8 },
  { german: 'das Kaninchen', bengali: 'খরগোশ', subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 9, aliasesDe: ['der Hase'] },

  // 13. ANIMAL_WILD (বন্য পশু ও পাখি)
  { german: 'der Vogel', bengali: 'পাখি', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Fisch', bengali: 'মাছ', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Löwe', bengali: 'সিংহ', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Tiger', bengali: 'বাঘ', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 4 },
  { german: 'der Elefant', bengali: 'হাতি', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Bär', bengali: 'ভাল্লুক', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Affe', bengali: 'বানর', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Maus', bengali: 'ইঁদুর', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Schlange', bengali: 'সাপ', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Wolf', bengali: 'নেকড়ে', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der Schmetterling', bengali: 'প্রজাপতি', subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN', clusterRank: 11 },

  // 14. PROFESSION (পেশা)
  { german: 'der Arzt', bengali: 'ডাক্তার', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 1, aliasesDe: ['die Ärztin'], aliasesBn: ['চিকিৎসক'] },
  { german: 'der Lehrer', bengali: 'শিক্ষক', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 2, aliasesDe: ['die Lehrerin'], aliasesBn: ['শিক্ষিকা'] },
  { german: 'der Ingenieur', bengali: 'প্রকৌশলী', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['ইঞ্জিনিয়ার'] },
  { german: 'der Koch', bengali: 'রাঁধুনি', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 4, aliasesDe: ['die Köchin'], aliasesBn: ['বাবুর্চি'] },
  { german: 'der Student', bengali: 'ছাত্র', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 5, aliasesDe: ['die Studentin', 'der Schüler'], aliasesBn: ['শিক্ষার্থী'] },
  { german: 'der Kellner', bengali: 'ওয়েটার', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Fahrer', bengali: 'চালক', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 7, aliasesBn: ['ড্রাইভার'] },
  { german: 'der Polizist', bengali: 'পুলিশ', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Verkäufer', bengali: 'বিক্রেতা', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Bäcker', bengali: 'রুটিওয়ালা', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der Bauer', bengali: 'কৃষক', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 11 },
  { german: 'der Journalist', bengali: 'সাংবাদিক', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 12 },
  { german: 'der Anwalt', bengali: 'আইনজীবী', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 13 },
  { german: 'die Krankenschwester', bengali: 'নার্স', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 14, aliasesBn: ['সেবিকা'] },
  { german: 'der Programmierer', bengali: 'প্রোগ্রামার', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 15 },
  { german: 'der Musiker', bengali: 'সংগীতশিল্পী', subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN', clusterRank: 16 },

  // 15. COLOR (রং)
  { german: 'rot', bengali: 'লাল', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 1 },
  { german: 'rosa', bengali: 'গোলাপি', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 2 },
  { german: 'orange', bengali: 'কমলা রং', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 3 },
  { german: 'gelb', bengali: 'হলুদ', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 4 },
  { german: 'grün', bengali: 'সবুজ', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 5 },
  { german: 'blau', bengali: 'নীল', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 6 },
  { german: 'lila', bengali: 'বেগুনি', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 7, aliasesDe: ['violett'] },
  { german: 'braun', bengali: 'বাদামি', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 8 },
  { german: 'grau', bengali: 'ধূসর', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 9 },
  { german: 'schwarz', bengali: 'কালো', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 10 },
  { german: 'weiß', bengali: 'সাদা', subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV', clusterRank: 11 },

  // 16. BODY_HEAD (মাথা ও মুখের অঙ্গ)
  { german: 'der Kopf', bengali: 'মাথা', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 1 },
  { german: 'das Gesicht', bengali: 'মুখমণ্ডল', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 2 },
  { german: 'das Auge', bengali: 'চোখ', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 3 },
  { german: 'das Ohr', bengali: 'কান', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Nase', bengali: 'নাক', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Mund', bengali: 'মুখ', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Zahn', bengali: 'দাঁত', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Lippe', bengali: 'ঠোঁট', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Zunge', bengali: 'জিহ্বা', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 9 },
  { german: 'das Haar', bengali: 'চুল', subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 10, aliasesDe: ['die Haare'] },

  // 17. BODY_LIMB (শরীরের অন্যান্য অঙ্গ)
  { german: 'die Hand', bengali: 'হাত', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Finger', bengali: 'আঙুল', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Arm', bengali: 'বাহু', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 3 },
  { german: 'die Schulter', bengali: 'কাঁধ', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Bein', bengali: 'পা', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 5 },
  { german: 'das Knie', bengali: 'হাঁটু', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Fuß', bengali: 'পায়ের পাতা', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Rücken', bengali: 'পিঠ', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Bauch', bengali: 'পেট', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 9 },
  { german: 'das Herz', bengali: 'হৃদয়', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 10, aliasesBn: ['হৃৎপিণ্ড'] },
  { german: 'der Hals', bengali: 'গলা', subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN', clusterRank: 11, aliasesBn: ['ঘাড়'] },

  // 18. HOUSEHOLD_FURNITURE (আসবাবপত্র ও ঘরের জিনিস)
  { german: 'der Tisch', bengali: 'টেবিল', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Stuhl', bengali: 'চেয়ার', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 2, aliasesBn: ['চেয়ার'] },
  { german: 'das Sofa', bengali: 'সোফা', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Sessel', bengali: 'আরামকেদারা', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Bett', bengali: 'বিছানা', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Schrank', bengali: 'আলমারি', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Kissen', bengali: 'বালিশ', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Decke', bengali: 'কম্বল', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Lampe', bengali: 'বাতি', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 9, aliasesBn: ['ল্যাম্প'] },
  { german: 'der Spiegel', bengali: 'আয়না', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 10, aliasesBn: ['আয়না'] },
  { german: 'das Fenster', bengali: 'জানালা', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 11 },
  { german: 'die Tür', bengali: 'দরজা', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 12 },
  { german: 'der Teppich', bengali: 'কার্পেট', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 13 },
  { german: 'die Uhr', bengali: 'ঘড়ি', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 14, aliasesBn: ['ঘড়ি'] },
  { german: 'der Schlüssel', bengali: 'চাবি', subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 15 },

  // 19. HOUSEHOLD_KITCHEN (ঘরের ও রান্নাঘরের জিনিস)
  { german: 'der Teller', bengali: 'প্লেট', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['থালা'] },
  { german: 'die Tasse', bengali: 'কাপ', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 2 },
  { german: 'das Glas', bengali: 'গ্লাস', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Löffel', bengali: 'চামচ', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Gabel', bengali: 'কাঁটাচামচ', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 5 },
  { german: 'das Messer', bengali: 'ছুরি', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 6 },
  { german: 'die Flasche', bengali: 'বোতল', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Kühlschrank', bengali: 'ফ্রিজ', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Herd', bengali: 'চুলা', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 9 },
  { german: 'das Buch', bengali: 'বই', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der Stift', bengali: 'কলম', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 11, aliasesDe: ['der Kugelschreiber'] },
  { german: 'das Heft', bengali: 'খাতা', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 12 },
  { german: 'der Fernseher', bengali: 'টেলিভিশন', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 13 },
  { german: 'das Telefon', bengali: 'টেলিফোন', subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', clusterRank: 14, aliasesDe: ['das Handy'] },

  // 20. ROOM_PLACE (স্থান ও কক্ষ)
  { german: 'das Haus', bengali: 'বাড়ি', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['বাড়ি', 'ঘর'] },
  { german: 'die Wohnung', bengali: 'বাসা', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 2, aliasesBn: ['ফ্ল্যাট'] },
  { german: 'das Zimmer', bengali: 'কক্ষ', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['রুম'] },
  { german: 'die Küche', bengali: 'রান্নাঘর', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Badezimmer', bengali: 'বাথরুম', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 5, aliasesDe: ['das Bad'] },
  { german: 'das Schlafzimmer', bengali: 'শোবার ঘর', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Wohnzimmer', bengali: 'বসার ঘর', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Garten', bengali: 'বাগান', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Schule', bengali: 'বিদ্যালয়', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 9, aliasesBn: ['স্কুল'] },
  { german: 'die Universität', bengali: 'বিশ্ববিদ্যালয়', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der Bahnhof', bengali: 'রেলস্টেশন', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 11 },
  { german: 'der Flughafen', bengali: 'বিমানবন্দর', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 12 },
  { german: 'das Krankenhaus', bengali: 'হাসপাতাল', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 13 },
  { german: 'der Supermarkt', bengali: 'সুপারমার্কেট', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 14 },
  { german: 'das Restaurant', bengali: 'রেস্তোরাঁ', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 15 },
  { german: 'das Büro', bengali: 'অফিস', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 16 },
  { german: 'die Bibliothek', bengali: 'গ্রন্থাগার', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 17, aliasesBn: ['লাইব্রেরি'] },
  { german: 'die Straße', bengali: 'রাস্তা', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 18 },
  { german: 'die Stadt', bengali: 'শহর', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 19 },
  { german: 'das Land', bengali: 'দেশ', subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', clusterRank: 20 },

  // 21. CLOTHING (পোশাক)
  { german: 'das Hemd', bengali: 'শার্ট', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['জামা'] },
  { german: 'die Hose', bengali: 'প্যান্ট', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 2 },
  { german: 'das Kleid', bengali: 'পোশাক', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 3 },
  { german: 'der Rock', bengali: 'স্কার্ট', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Jacke', bengali: 'জ্যাকেট', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Mantel', bengali: 'কোট', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 6 },
  { german: 'der Schuh', bengali: 'জুতা', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 7 },
  { german: 'die Socke', bengali: 'মোজা', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 8 },
  { german: 'der Hut', bengali: 'টুপি', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 9, aliasesDe: ['die Mütze'] },
  { german: 'der Pullover', bengali: 'সোয়েটার', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 10 },
  { german: 'die Brille', bengali: 'চশমা', subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', clusterRank: 11 },

  // 22. TRANSPORT (যানবাহন)
  { german: 'das Auto', bengali: 'গাড়ি', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 1, aliasesBn: ['গাড়ি'] },
  { german: 'der Bus', bengali: 'বাস', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Zug', bengali: 'ট্রেন', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 3 },
  { german: 'das Fahrrad', bengali: 'সাইকেল', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 4 },
  { german: 'das Flugzeug', bengali: 'বিমান', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 5 },
  { german: 'das Schiff', bengali: 'জাহাজ', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 6 },
  { german: 'die U-Bahn', bengali: 'মেট্রো রেল', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 7 },
  { german: 'das Taxi', bengali: 'ট্যাক্সি', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 8 },
  { german: 'das Motorrad', bengali: 'মোটরসাইকেল', subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', clusterRank: 9 },

  // 23. WEATHER_NATURE (প্রকৃতি ও আবহাওয়া)
  { german: 'die Sonne', bengali: 'সূর্য', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 1 },
  { german: 'der Regen', bengali: 'বৃষ্টি', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 2 },
  { german: 'der Schnee', bengali: 'তুষার', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 3, aliasesBn: ['বরফ'] },
  { german: 'der Wind', bengali: 'বাতাস', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 4 },
  { german: 'die Wolke', bengali: 'মেঘ', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 5 },
  { german: 'der Himmel', bengali: 'আকাশ', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 6 },
  { german: 'das Wetter', bengali: 'আবহাওয়া', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 7 },
  { german: 'der Baum', bengali: 'গাছ', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 8 },
  { german: 'die Blume', bengali: 'ফুল', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Berg', bengali: 'পাহাড়', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 10 },
  { german: 'der Fluss', bengali: 'নদী', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 11 },
  { german: 'das Meer', bengali: 'সমুদ্র', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 12 },
  { german: 'der Wald', bengali: 'বন', subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN', clusterRank: 13 },

  // 24. NUMBER (সংখ্যা)
  { german: 'eins', bengali: 'এক', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 1 },
  { german: 'zwei', bengali: 'দুই', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 2 },
  { german: 'drei', bengali: 'তিন', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 3 },
  { german: 'vier', bengali: 'চার', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 4 },
  { german: 'fünf', bengali: 'পাঁচ', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 5 },
  { german: 'sechs', bengali: 'ছয়', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 6, aliasesBn: ['ছয়'] },
  { german: 'sieben', bengali: 'সাত', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 7 },
  { german: 'acht', bengali: 'আট', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 8 },
  { german: 'neun', bengali: 'নয়', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 9, aliasesBn: ['নয়'] },
  { german: 'zehn', bengali: 'দশ', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 10 },
  { german: 'zwanzig', bengali: 'বিশ', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 11 },
  { german: 'hundert', bengali: 'একশ', subCategory: 'NUMBER', broadCategory: 'NUMBER', pos: 'OTHER', clusterRank: 12 },

  // 25. GREETING_PHRASE (সম্ভাষণ ও অভিব্যক্তি)
  { german: 'Hallo', bengali: 'হ্যালো', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 1 },
  { german: 'Guten Morgen', bengali: 'সুপ্রভাত', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 2 },
  { german: 'Guten Tag', bengali: 'শুভ দিন', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 3 },
  { german: 'Guten Abend', bengali: 'শুভ সন্ধ্যা', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 4 },
  { german: 'Gute Nacht', bengali: 'শুভ রাত্রি', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 5 },
  { german: 'Tschüss', bengali: 'বিদায়', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 6, aliasesDe: ['Auf Wiedersehen'] },
  { german: 'Danke', bengali: 'ধন্যবাদ', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 7, aliasesDe: ['Danke schön', 'Vielen Dank'] },
  { german: 'Bitte', bengali: 'দয়া করে', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 8, aliasesBn: ['অনুগ্রহ করে'] },
  { german: 'Entschuldigung', bengali: 'দুঃখিত', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 9 },
  { german: 'Willkommen', bengali: 'স্বাগতম', subCategory: 'GREETING_PHRASE', broadCategory: 'PHRASE', pos: 'PHRASE', clusterRank: 10 },

  // 26. VERB GROUPS
  { german: 'lernen', bengali: 'শেখা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 1 },
  { german: 'verstehen', bengali: 'বোঝা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 2 },
  { german: 'wissen', bengali: 'জানা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 3 },
  { german: 'denken', bengali: 'ভাবা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 4, aliasesBn: ['চিন্তা করা'] },
  { german: 'kennen', bengali: 'চেনা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 5 },
  { german: 'vergessen', bengali: 'ভুলে যাওয়া', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 6 },
  { german: 'glauben', bengali: 'বিশ্বাস করা', subCategory: 'VERB_COGNITIVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 7 },

  { german: 'sprechen', bengali: 'কথা বলা', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 1 },
  { german: 'sagen', bengali: 'বলা', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 2 },
  { german: 'fragen', bengali: 'জিজ্ঞাসা করা', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 3 },
  { german: 'antworten', bengali: 'উত্তর দেওয়া', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 4 },
  { german: 'lesen', bengali: 'পড়া', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 5, aliasesBn: ['পড়া'] },
  { german: 'schreiben', bengali: 'লেখা', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 6 },
  { german: 'hören', bengali: 'শোনা', subCategory: 'VERB_COMM', broadCategory: 'VERB', pos: 'VERB', clusterRank: 7 },

  { german: 'gehen', bengali: 'যাওয়া', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 1, aliasesBn: ['যাওয়া'] },
  { german: 'kommen', bengali: 'আসা', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 2 },
  { german: 'fahren', bengali: 'গাড়িতে যাওয়া', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 3, aliasesBn: ['চালানো'] },
  { german: 'laufen', bengali: 'দৌড়ানো', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 4, aliasesBn: ['হাঁটা'] },
  { german: 'fliegen', bengali: 'উড়ে যাওয়া', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 5 },
  { german: 'reisen', bengali: 'ভ্রমণ করা', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 6 },
  { german: 'bleiben', bengali: 'থাকা', subCategory: 'VERB_MOVE', broadCategory: 'VERB', pos: 'VERB', clusterRank: 7 },

  { german: 'essen', bengali: 'খাওয়া', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 1 },
  { german: 'trinken', bengali: 'পান করা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 2 },
  { german: 'kochen', bengali: 'রান্না করা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 3 },
  { german: 'schlafen', bengali: 'ঘুমানো', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 4 },
  { german: 'arbeiten', bengali: 'কাজ করা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 5 },
  { german: 'kaufen', bengali: 'কেনা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 6 },
  { german: 'helfen', bengali: 'সাহায্য করা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 7 },
  { german: 'suchen', bengali: 'খোঁজা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 8 },
  { german: 'öffnen', bengali: 'খোলা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 9 },
  { german: 'schließen', bengali: 'বন্ধ করা', subCategory: 'VERB_DAILY', broadCategory: 'VERB', pos: 'VERB', clusterRank: 10 },

  // 27. ADJECTIVE GROUPS
  { german: 'gut', bengali: 'ভালো', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 1 },
  { german: 'schlecht', bengali: 'খারাপ', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 2 },
  { german: 'wichtig', bengali: 'গুরুত্বপূর্ণ', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 3 },
  { german: 'richtig', bengali: 'সঠিক', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 4 },
  { german: 'falsch', bengali: 'ভুল', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 5 },
  { german: 'einfach', bengali: 'সহজ', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 6 },
  { german: 'schwer', bengali: 'কঠিন', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 7 },
  { german: 'schön', bengali: 'সুন্দর', subCategory: 'ADJECTIVE_QUALITY', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 8 },

  { german: 'groß', bengali: 'বড়', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 1, aliasesBn: ['বড়'] },
  { german: 'klein', bengali: 'ছোট', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 2 },
  { german: 'lang', bengali: 'লম্বা', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 3 },
  { german: 'kurz', bengali: 'খাটো', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 4 },
  { german: 'schnell', bengali: 'দ্রুত', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 5 },
  { german: 'langsam', bengali: 'ধীর', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 6 },
  { german: 'neu', bengali: 'নতুন', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 7 },
  { german: 'alt', bengali: 'পুরোনো', subCategory: 'ADJECTIVE_SIZE_SPEED', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 8 },

  { german: 'glücklich', bengali: 'সুখী', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 1 },
  { german: 'traurig', bengali: 'দুঃখিত', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 2 },
  { german: 'müde', bengali: 'ক্লান্ত', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 3 },
  { german: 'freundlich', bengali: 'বন্ধুত্বপূর্ণ', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 4 },
  { german: 'gesund', bengali: 'সুস্থ', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 5 },
  { german: 'krank', bengali: 'অসুস্থ', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 6 },
  { german: 'hungrig', bengali: 'ক্ষুধার্ত', subCategory: 'ADJECTIVE_FEELING', broadCategory: 'ADJECTIVE', pos: 'ADJEKTIV', clusterRank: 7 },

  // Additional starter-vocab common nouns
  { german: 'die Sprache', bengali: 'ভাষা', subCategory: 'GENERAL_NOUN', broadCategory: 'GENERAL', pos: 'NOMEN', clusterRank: 1 },
  { german: 'die Arbeit', bengali: 'কাজ', subCategory: 'GENERAL_NOUN', broadCategory: 'GENERAL', pos: 'NOMEN', clusterRank: 2 },
  { german: 'die Zeit', bengali: 'সময়', subCategory: 'TIME_UNIT', broadCategory: 'TIME', pos: 'NOMEN', clusterRank: 9 },
  { german: 'der Freund', bengali: 'বন্ধু', subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN', clusterRank: 11, aliasesDe: ['die Freundin'] },
];

// Bengali keyword fallback cues so any newly added word gets matched accurately
const BENGALI_CUES: Array<{
  keywords: string[];
  subCategory: McqSubCategory;
  broadCategory: McqBroadCategory;
  pos: WordPos;
}> = [
  { keywords: ['সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার', 'রবিবার'], subCategory: 'WEEKDAY', broadCategory: 'TIME', pos: 'NOMEN' },
  { keywords: ['জানুয়ারি', 'জানুয়ারি', 'ফেব্রুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'], subCategory: 'MONTH', broadCategory: 'TIME', pos: 'NOMEN' },
  { keywords: ['বসন্ত', 'গ্রীষ্ম', 'শরৎ', 'হেমন্ত', 'শীতকাল'], subCategory: 'SEASON', broadCategory: 'TIME', pos: 'NOMEN' },
  { keywords: ['বাবা', 'পিতা', 'মাতা', 'ভাই', 'বোন', 'ছেলে', 'মেয়ে', 'মেয়ে', 'স্বামী', 'স্ত্রী', 'সন্তান'], subCategory: 'FAMILY_CLOSE', broadCategory: 'FAMILY', pos: 'NOMEN' },
  { keywords: ['দাদা', 'দাদি', 'নানা', 'নানি', 'চাচা', 'মামা', 'খালা', 'ফুপু', 'চাচাতো', 'মামাতো', 'ভাইপো', 'ভাগ্নে', 'নাতি', 'নাতনি'], subCategory: 'FAMILY_EXTENDED', broadCategory: 'FAMILY', pos: 'NOMEN' },
  { keywords: ['আপেল', 'কলা', 'কমলা', 'নাশপাতি', 'আঙুর', 'স্ট্রবেরি', 'চেরি', 'লেবু', 'আম', 'আনারস', 'তরমুজ', 'পেয়ারা', 'কাঁঠাল', 'ফল'], subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN' },
  { keywords: ['আলু', 'টমেটো', 'পেঁয়াজ', 'পেঁয়াজ', 'গাজর', 'শসা', 'সালাদ', 'বাঁধাকপি', 'ফুলকপি', 'রসুন', 'বেগুন', 'সবজি'], subCategory: 'VEGETABLE', broadCategory: 'FOOD_DRINK', pos: 'NOMEN' },
  { keywords: ['রুটি', 'পনির', 'মাখন', 'ডিম', 'মাংস', 'ভাত', 'স্যুপ', 'কেক', 'চিনি', 'লবণ', 'মধু', 'নুডলস', 'নাশতা', 'খাবার'], subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN' },
  { keywords: ['পানি', 'দুধ', 'কফি', 'জুস', 'শরবত', 'বিয়ার', 'ওয়াইন', 'পানীয়'], subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN' },
  { keywords: ['কুকুর', 'বিড়াল', 'বিড়াল', 'ঘোড়া', 'ঘোড়া', 'গরু', 'ভেড়া', 'ভেড়া', 'ছাগল', 'মুরগি', 'হাঁস', 'খরগোশ'], subCategory: 'ANIMAL_DOMESTIC', broadCategory: 'ANIMAL', pos: 'NOMEN' },
  { keywords: ['পাখি', 'মাছ', 'সিংহ', 'বাঘ', 'হাতি', 'ভাল্লুক', 'বানর', 'ইঁদুর', 'সাপ', 'নেকড়ে', 'প্রজাপতি', 'হরিণ'], subCategory: 'ANIMAL_WILD', broadCategory: 'ANIMAL', pos: 'NOMEN' },
  { keywords: ['ডাক্তার', 'চিকিৎসক', 'শিক্ষক', 'শিক্ষিকা', 'প্রকৌশলী', 'ইঞ্জিনিয়ার', 'রাঁধুনি', 'ছাত্র', 'ওয়েটার', 'চালক', 'ড্রাইভার', 'পুলিশ', 'বিক্রেতা', 'কৃষক', 'সাংবাদিক', 'আইনজীবী', 'নার্স', 'প্রোগ্রামার'], subCategory: 'PROFESSION', broadCategory: 'PROFESSION', pos: 'NOMEN' },
  { keywords: ['লাল', 'নীল', 'সবুজ', 'হলুদ', 'কালো', 'সাদা', 'বাদামি', 'ধূসর', 'গোলাপি', 'বেগুনি', 'রং'], subCategory: 'COLOR', broadCategory: 'COLOR', pos: 'ADJEKTIV' },
  { keywords: ['মাথা', 'মুখমণ্ডল', 'চোখ', 'কান', 'নাক', 'দাঁত', 'ঠোঁট', 'জিহ্বা', 'চুল'], subCategory: 'BODY_HEAD', broadCategory: 'BODY_PART', pos: 'NOMEN' },
  { keywords: ['হাত', 'আঙুল', 'বাহু', 'কাঁধ', 'পা', 'হাঁটু', 'পিঠ', 'পেট', 'হৃদয়', 'গলা'], subCategory: 'BODY_LIMB', broadCategory: 'BODY_PART', pos: 'NOMEN' },
  { keywords: ['টেবিল', 'চেয়ার', 'চেয়ার', 'সোফা', 'বিছানা', 'আলমারি', 'বালিশ', 'কম্বল', 'বাতি', 'ল্যাম্প', 'আয়না', 'আয়না', 'জানালা', 'দরজা', 'কার্পেট', 'ঘড়ি', 'ঘড়ি', 'চাবি'], subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN' },
  { keywords: ['প্লেট', 'থালা', 'কাপ', 'গ্লাস', 'চামচ', 'ছুরি', 'বোতল', 'ফ্রিজ', 'চুলা', 'বই', 'কলম', 'খাতা', 'টেলিভিশন'], subCategory: 'HOUSEHOLD_KITCHEN', broadCategory: 'HOUSEHOLD', pos: 'NOMEN' },
  { keywords: ['শার্ট', 'জামা', 'প্যান্ট', 'পোশাক', 'স্কার্ট', 'জ্যাকেট', 'কোট', 'জুতা', 'মোজা', 'টুপি', 'সোয়েটার', 'চশমা'], subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN' },
  { keywords: ['গাড়ি', 'গাড়ি', 'বাস', 'ট্রেন', 'সাইকেল', 'বিমান', 'জাহাজ', 'মেট্রো', 'ট্যাক্সি', 'মোটরসাইকেল'], subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN' },
  { keywords: ['বাড়ি', 'বাড়ি', 'বাসা', 'ফ্ল্যাট', 'কক্ষ', 'রান্নাঘর', 'বাথরুম', 'বাগান', 'বিদ্যালয়', 'স্কুল', 'বিশ্ববিদ্যালয়', 'রেলস্টেশন', 'বিমানবন্দর', 'হাসপাতাল', 'সুপারমার্কেট', 'রেস্তোরাঁ', 'অফিস', 'গ্রন্থাগার', 'রাস্তা', 'শহর', 'দেশ'], subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN' },
  { keywords: ['সূর্য', 'বৃষ্টি', 'তুষার', 'বরফ', 'বাতাস', 'মেঘ', 'আকাশ', 'আবহাওয়া', 'গাছ', 'ফুল', 'পাহাড়', 'নদী', 'সমুদ্র'], subCategory: 'WEATHER_NATURE', broadCategory: 'NATURE', pos: 'NOMEN' },
];

function normText(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:"'()„“।]+/g, '')
    .trim();
}

function splitGermanArticle(text: string): { article: string | null; core: string } {
  const m = /^(der|die|das|ein|eine|einen|einem|einer)\s+(.+)$/i.exec(text.trim());
  if (!m) {
    return { article: null, core: text.trim() };
  }
  return { article: m[1].toLowerCase(), core: m[2].trim() };
}

function splitMeaningVariants(primary: string, extra?: string[]): string[] {
  const list: string[] = [];
  const push = (val: string) => {
    const trimmed = val.normalize('NFC').trim();
    if (!trimmed) return;
    list.push(trimmed);
    const noParens = trimmed.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (noParens && noParens !== trimmed) list.push(noParens);
    for (const part of trimmed.split(/[\/,;|]+/)) {
      const p = part.trim();
      if (p) list.push(p);
    }
  };
  push(primary);
  for (const v of extra || []) push(v);
  return list;
}

// Build fast lookup maps once
const LEXICON_BY_DE_CORE = new Map<string, LexiconEntry>();
const LEXICON_BY_BN = new Map<string, LexiconEntry>();

for (const entry of RAW_LEXICON) {
  const { core } = splitGermanArticle(normText(entry.german));
  if (core && !LEXICON_BY_DE_CORE.has(core)) {
    LEXICON_BY_DE_CORE.set(core, entry);
  }
  for (const alias of entry.aliasesDe || []) {
    const aliasCore = splitGermanArticle(normText(alias)).core;
    if (aliasCore && !LEXICON_BY_DE_CORE.has(aliasCore)) {
      LEXICON_BY_DE_CORE.set(aliasCore, entry);
    }
  }
  const bnNorm = normText(entry.bengali);
  if (bnNorm && !LEXICON_BY_BN.has(bnNorm)) {
    LEXICON_BY_BN.set(bnNorm, entry);
  }
  for (const bnAlias of entry.aliasesBn || []) {
    const bnAliasNorm = normText(bnAlias);
    if (bnAliasNorm && !LEXICON_BY_BN.has(bnAliasNorm)) {
      LEXICON_BY_BN.set(bnAliasNorm, entry);
    }
  }
}

function inferPosFromWord(word: Pick<VocabularyWord, 'german' | 'partOfSpeech'>): WordPos {
  const posRaw = (word.partOfSpeech || '').trim().toLowerCase();
  if (posRaw.includes('nomen') || posRaw.includes('noun') || posRaw.includes('substantiv')) {
    return 'NOMEN';
  }
  if (posRaw.includes('verb')) return 'VERB';
  if (posRaw.includes('adj')) return 'ADJEKTIV';
  if (posRaw.includes('phrase') || posRaw.includes('ausdruck')) return 'PHRASE';

  const trimmed = word.german.trim();
  const { article } = splitGermanArticle(trimmed);
  if (article) return 'NOMEN';
  if (trimmed.includes(' ')) return 'PHRASE';
  if (/^[A-ZÄÖÜ]/.test(trimmed)) return 'NOMEN';
  if (/^[a-zäöüß]+(en|eln|ern)$/.test(trimmed) && trimmed.length > 4) return 'VERB';
  return 'ADJEKTIV';
}

export function classifyVocabWord(
  word: Pick<VocabularyWord, 'german' | 'bengali' | 'partOfSpeech' | 'acceptedVariants'>
): WordClassification {
  const deNorm = normText(word.german);
  const { article, core } = splitGermanArticle(deNorm);

  // 1. Exact German core lookup in curated lexicon
  let matched = LEXICON_BY_DE_CORE.get(core);

  // Feminine -in profession lookup (e.g., Ärztin, Lehrerin, Köchin, Studentin, Verkäuferin)
  if (!matched && core.endsWith('in') && core.length > 4) {
    const masc = core.slice(0, -2);
    const mascNoUmlaut = masc.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
    matched = LEXICON_BY_DE_CORE.get(masc) || LEXICON_BY_DE_CORE.get(mascNoUmlaut);
  }

  // 2. Exact Bengali meaning lookup
  if (!matched) {
    for (const variant of splitMeaningVariants(word.bengali, word.acceptedVariants)) {
      const m = LEXICON_BY_BN.get(normText(variant));
      if (m) {
        matched = m;
        break;
      }
    }
  }

  if (matched) {
    return {
      subCategory: matched.subCategory,
      broadCategory: matched.broadCategory,
      pos: matched.pos,
      article,
      coreGerman: core,
      clusterRank: matched.clusterRank,
    };
  }

  // 3. Compound German noun suffix matching
  const inferredPos = inferPosFromWord(word);
  if (inferredPos === 'NOMEN') {
    if (/(zimmer|küche|schule|haus|halle|markt|platz|straße|bahnhof|büro)$/.test(core)) {
      return { subCategory: 'ROOM_PLACE', broadCategory: 'PLACE', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(schrank|tisch|stuhl|lampe|sofa|bett|spiegel|teppich|fenster)$/.test(core)) {
      return { subCategory: 'HOUSEHOLD_FURNITURE', broadCategory: 'HOUSEHOLD', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(saft|tee|kaffee|milch|wasser|wein|bier)$/.test(core)) {
      return { subCategory: 'DRINK', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(brot|käse|fleisch|suppe|salat|kuchen|essen)$/.test(core)) {
      return { subCategory: 'FOOD', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(apfel|beere|frucht|obst|melone)$/.test(core)) {
      return { subCategory: 'FRUIT', broadCategory: 'FOOD_DRINK', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(bahn|zug|wagen|auto|bus|schiff|rad|flugzeug)$/.test(core)) {
      return { subCategory: 'TRANSPORT', broadCategory: 'TRANSPORT', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
    if (/(kleid|hemd|hose|jacke|mantel|schuh|socke|mütze|hut)$/.test(core)) {
      return { subCategory: 'CLOTHING', broadCategory: 'CLOTHING', pos: 'NOMEN', article, coreGerman: core, clusterRank: null };
    }
  }

  // 4. Bengali semantic keyword lookup
  const bnFull = normText(word.bengali);
  const bnTokens = new Set(bnFull.split(/[\s,;/|।-]+/).filter(Boolean));
  for (const cue of BENGALI_CUES) {
    if (cue.keywords.some((kw) => bnTokens.has(kw) || bnFull === kw)) {
      return {
        subCategory: cue.subCategory,
        broadCategory: cue.broadCategory,
        pos: cue.pos,
        article,
        coreGerman: core,
        clusterRank: null,
      };
    }
  }

  // 5. Fallback by grammatical Part of Speech
  const fallbackSub: McqSubCategory =
    inferredPos === 'NOMEN'
      ? 'GENERAL_NOUN'
      : inferredPos === 'VERB'
      ? 'GENERAL_VERB'
      : inferredPos === 'ADJEKTIV'
      ? 'GENERAL_ADJECTIVE'
      : inferredPos === 'PHRASE'
      ? 'GENERAL_PHRASE'
      : 'GENERAL';

  return {
    subCategory: fallbackSub,
    broadCategory:
      inferredPos === 'VERB'
        ? 'VERB'
        : inferredPos === 'ADJEKTIV'
        ? 'ADJECTIVE'
        : inferredPos === 'PHRASE'
        ? 'PHRASE'
        : 'GENERAL',
    pos: inferredPos,
    article,
    coreGerman: core,
    clusterRank: null,
  };
}

function stringSimilarity(a: string, b: string): number {
  const s1 = normText(a);
  const s2 = normText(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  // Shared prefix ratio
  let prefix = 0;
  const minLen = Math.min(s1.length, s2.length);
  while (prefix < minLen && s1[prefix] === s2[prefix]) prefix++;
  const prefixScore = prefix / Math.max(s1.length, s2.length);

  // Character bigram Jaccard similarity
  const bigrams = (s: string) => {
    const set = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const b1 = bigrams(s1);
  const b2 = bigrams(s2);
  let inter = 0;
  for (const g of b1) {
    if (b2.has(g)) inter++;
  }
  const union = b1.size + b2.size - inter;
  const bigramScore = union > 0 ? inter / union : 0;

  // Length similarity
  const lenScore = 1 - Math.abs(s1.length - s2.length) / Math.max(s1.length, s2.length, 1);

  return prefixScore * 0.4 + bigramScore * 0.4 + lenScore * 0.2;
}

interface CandidateOption {
  german: string;
  bengali: string;
  classification: WordClassification;
  fromExamPool: boolean;
  fromDbPool: boolean;
}

function localShuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates N slot indices in {0, 1, 2, 3} (A, B, C, D) that are uniformly distributed,
 * truly randomized, free of A/B bias, and free of predictable cycles or 3+ consecutive repeats.
 */
export function generateNonPatternedSlotIndices(
  count: number,
  rng: () => number = Math.random
): number[] {
  if (count <= 0) return [];
  const slots: number[] = [];

  while (slots.length < count) {
    const block = localShuffle([0, 1, 2, 3], rng);
    for (const s of block) {
      if (slots.length < count) slots.push(s);
    }
  }

  // Final global Fisher-Yates shuffle on small remainder? No, balanced blocks keep ~25% each;
  // break consecutive streaks of 3+ identical slots and break simple 0,1,2,3 or 0,1,0,1 patterns
  for (let i = 2; i < slots.length; i++) {
    if (slots[i] === slots[i - 1] && slots[i - 1] === slots[i - 2]) {
      // Find a neighbor to swap with
      for (let j = i + 1; j < slots.length; j++) {
        if (slots[j] !== slots[i]) {
          [slots[i], slots[j]] = [slots[j], slots[i]];
          break;
        }
      }
    }
  }

  // Break repeating step patterns (e.g. +1 mod 4 over 4+ consecutive questions)
  if (slots.length >= 4) {
    for (let i = 3; i < slots.length; i++) {
      const d1 = (slots[i - 2] - slots[i - 3] + 4) % 4;
      const d2 = (slots[i - 1] - slots[i - 2] + 4) % 4;
      const d3 = (slots[i] - slots[i - 1] + 4) % 4;
      if (d1 === d2 && d2 === d3) {
        const swapWith = (i + 1) < slots.length ? i + 1 : i - 2;
        if (slots[swapWith] !== slots[i]) {
          [slots[i], slots[swapWith]] = [slots[swapWith], slots[i]];
        }
      }
    }
  }

  return slots;
}

function buildOptionCollisionKeys(
  text: string,
  direction: 'DE_TO_BN' | 'BN_TO_DE',
  extraVariants?: string[]
): string[] {
  const keys = new Set<string>();
  const add = (val: string) => {
    const n = normText(val);
    if (!n) return;
    keys.add(n);
    if (direction === 'BN_TO_DE') {
      const { core } = splitGermanArticle(n);
      if (core) keys.add(`core:${core}`);
    }
  };
  add(text);
  for (const variant of splitMeaningVariants(text, extraVariants)) {
    add(variant);
  }
  return Array.from(keys);
}

function scoreCandidateForWord(params: {
  target: VocabularyWord;
  targetClass: WordClassification;
  cand: CandidateOption;
  direction: 'DE_TO_BN' | 'BN_TO_DE';
  difficulty: ExamDifficulty;
}): number {
  const { target, targetClass, cand, direction, difficulty } = params;
  const candClass = cand.classification;

  const isSpecificTarget =
    targetClass.broadCategory !== 'GENERAL' &&
    targetClass.broadCategory !== 'VERB' &&
    targetClass.broadCategory !== 'ADJECTIVE' &&
    targetClass.broadCategory !== 'PHRASE';

  const sameSub = candClass.subCategory === targetClass.subCategory;
  const sameBroad = candClass.broadCategory === targetClass.broadCategory;
  const samePos = candClass.pos === targetClass.pos;
  const sameArticle =
    Boolean(targetClass.article) &&
    Boolean(candClass.article) &&
    targetClass.article === candClass.article;

  let score = 0;

  // 1. Category coherence (dominant weight so irrelevant categories are NEVER picked when category words exist)
  if (sameSub) {
    score += 10_000;
  } else if (sameBroad) {
    score += difficulty === 'EASY' ? 8_500 : 5_000;
  } else if (isSpecificTarget) {
    // Penalize cross-category candidates heavily when target belongs to a concrete semantic category
    score += samePos ? 400 : 50;
  } else if (samePos) {
    score += 3_000;
  }

  // 2. Prefer real words from the user's exam/DB slightly when within the same category tier
  if (cand.fromExamPool) score += 220;
  else if (cand.fromDbPool) score += 120;

  // 3. Similarity / Confusion metrics
  const targetOptionText = direction === 'DE_TO_BN' ? target.bengali : target.german;
  const candOptionText = direction === 'DE_TO_BN' ? cand.bengali : cand.german;
  const textSim = stringSimilarity(targetOptionText, candOptionText);

  let clusterCloseness = 0.5;
  if (
    sameSub &&
    targetClass.clusterRank !== null &&
    candClass.clusterRank !== null
  ) {
    const diff = Math.abs(targetClass.clusterRank - candClass.clusterRank);
    clusterCloseness = Math.max(0, 1 - Math.min(diff, 8) / 8);
  }

  if (difficulty === 'HARD') {
    // Hard: maximize confusion — adjacent meanings, identical German article, look-alike spelling
    score += clusterCloseness * 900;
    score += textSim * 700;
    if (direction === 'BN_TO_DE' && sameArticle) {
      score += 650;
    }
    score += Math.random() * 140; // small tie-breaker so repeated builds vary slightly
  } else if (difficulty === 'MEDIUM') {
    // Medium: genuine same-category distractors with natural variety
    score += clusterCloseness * 250;
    score += textSim * 200;
    if (direction === 'BN_TO_DE' && sameArticle) {
      score += 180;
    }
    score += Math.random() * 650;
  } else {
    // Easy: still same category, but favor clearer contrasts (lower orthographic/cluster overlap)
    score += (1 - clusterCloseness) * 500;
    score += (1 - textSim) * 450;
    if (direction === 'BN_TO_DE' && targetClass.article && candClass.article && targetClass.article !== candClass.article) {
      score += 220;
    }
    score += Math.random() * 450;
  }

  return score;
}

export function buildMcqOptionsForWord(params: {
  word: VocabularyWord;
  direction: 'DE_TO_BN' | 'BN_TO_DE';
  difficulty: ExamDifficulty;
  vocabPool: VocabularyWord[];
  allVocabPool?: VocabularyWord[];
  targetSlotIndex: number;
}): { options: string[]; correctAnswer: string } {
  const { word, direction, difficulty, vocabPool, allVocabPool = [], targetSlotIndex } = params;
  const correctAnswer = (direction === 'DE_TO_BN' ? word.bengali : word.german).trim();
  const targetClass = classifyVocabWord(word);

  // Build forbidden key set so correct answer or any of its variants NEVER appear as a distractor
  const forbiddenKeys = new Set<string>(
    buildOptionCollisionKeys(correctAnswer, direction, word.acceptedVariants)
  );

  // Merge candidate pool: exam vocabPool -> allVocabPool -> built-in curated lexicon
  const candidates: CandidateOption[] = [];
  const seenCandidateKeys = new Set<string>();

  const tryRegisterCandidate = (cand: CandidateOption) => {
    const optText = direction === 'DE_TO_BN' ? cand.bengali : cand.german;
    const keys = buildOptionCollisionKeys(optText, direction);
    if (keys.some((k) => forbiddenKeys.has(k))) return;
    if (keys.some((k) => seenCandidateKeys.has(k))) return;
    for (const k of keys) seenCandidateKeys.add(k);
    candidates.push(cand);
  };

  for (const v of vocabPool) {
    if (v.id === word.id) continue;
    tryRegisterCandidate({
      german: v.german.trim(),
      bengali: v.bengali.trim(),
      classification: classifyVocabWord(v),
      fromExamPool: true,
      fromDbPool: true,
    });
  }

  for (const v of allVocabPool) {
    if (v.id === word.id) continue;
    tryRegisterCandidate({
      german: v.german.trim(),
      bengali: v.bengali.trim(),
      classification: classifyVocabWord(v),
      fromExamPool: false,
      fromDbPool: true,
    });
  }

  for (const lex of RAW_LEXICON) {
    tryRegisterCandidate({
      german: lex.german,
      bengali: lex.bengali,
      classification: {
        subCategory: lex.subCategory,
        broadCategory: lex.broadCategory,
        pos: lex.pos,
        article: splitGermanArticle(normText(lex.german)).article,
        coreGerman: splitGermanArticle(normText(lex.german)).core,
        clusterRank: lex.clusterRank,
      },
      fromExamPool: false,
      fromDbPool: false,
    });
  }

  // Score every candidate and pick the best 3 distractors
  const ranked = candidates
    .map((cand) => ({
      cand,
      score: scoreCandidateForWord({
        target: word,
        targetClass,
        cand,
        direction,
        difficulty,
      }),
    }))
    .sort((a, b) => b.score - a.score);

  const chosenDistractors: string[] = [];
  const usedOptionKeys = new Set<string>(forbiddenKeys);

  for (const item of ranked) {
    if (chosenDistractors.length >= 3) break;
    const optText = (direction === 'DE_TO_BN' ? item.cand.bengali : item.cand.german).trim();
    if (!optText) continue;
    const keys = buildOptionCollisionKeys(optText, direction);
    if (keys.some((k) => usedOptionKeys.has(k))) continue;
    for (const k of keys) usedOptionKeys.add(k);
    chosenDistractors.push(optText);
  }

  // Place the correct answer cleanly at targetSlotIndex (0..3) and distractors in remaining slots
  const clampedSlot = Math.max(0, Math.min(3, targetSlotIndex));
  const shuffledDistractors = localShuffle(chosenDistractors);
  const options: string[] = ['', '', '', ''];
  options[clampedSlot] = correctAnswer;

  let dIdx = 0;
  for (let slot = 0; slot < 4; slot++) {
    if (slot === clampedSlot) continue;
    if (dIdx < shuffledDistractors.length) {
      options[slot] = shuffledDistractors[dIdx++];
    }
  }

  // Clean filter in the rare theoretical case of < 4 candidates
  const finalOptions = options.filter(Boolean);
  return {
    options: finalOptions,
    correctAnswer,
  };
}
