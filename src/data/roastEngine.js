export const CATEGORIES = [
  { id: 'chai', label: 'Chai / Coffee', emoji: '☕', color: '#F59E0B' },
  { id: 'food', label: 'Food & Zomato', emoji: '🍔', color: '#EF4444' },
  { id: 'travel', label: 'Auto / Cab', emoji: '🛵', color: '#38BDF8' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#A855F7' },
  { id: 'fun', label: 'Fun & Movies', emoji: '🎬', color: '#EC4899' },
  { id: 'other', label: 'Other', emoji: '💸', color: '#10B981' },
];

export const QUICK_PRESETS = [
  { id: 'p-chai', title: 'Chai & Sutta/Snack', amount: 40, category: 'chai', emoji: '☕' },
  { id: 'p-momos', title: 'Plate Momos', amount: 80, category: 'food', emoji: '🥟' },
  { id: 'p-auto', title: 'Auto / Metro', amount: 120, category: 'travel', emoji: '🛵' },
  { id: 'p-coffee', title: 'Iced Coffee', amount: 180, category: 'chai', emoji: '🧊' },
  { id: 'p-zomato', title: 'Zomato / Swiggy', amount: 260, category: 'food', emoji: '🍕' },
  { id: 'p-movie', title: 'Movie / Hangout', amount: 350, category: 'fun', emoji: '🎬' },
];

export const ROAST_MODES = [
  { id: 'bestie', name: 'Bestie Mode', emoji: '😎', pro: false, desc: 'Sarcastic dost jo sach bolta hai' },
  { id: 'mummy', name: 'Desi Mummy', emoji: '🩴', pro: false, desc: 'Ghar ke dal-chawal yaad dilane wali' },
  { id: 'shark', name: 'Shark Tank', emoji: '🦈', pro: true, desc: 'Burn rate & personal equity roast' },
];

const ROAST_TEMPLATES = {
  bestie: {
    chai: [
      '₹{amount} ki coffee/chai? Tapri wala Raju bhaiya ro raha hai kone mein.',
      'Bhai har 4 ghante mein caffeine nahi piya toh system hang ho jata hai kya? ₹{amount} gaye!',
      'Iced coffee aur aesthetics ke chakkar mein mahine ke end mein Maggi bhi udhar pe khayega.'
    ],
    food: [
      '₹{amount} ka khana? Bhai pet bhar raha hai ya Zomato ka stock upar le ja raha hai?',
      'Delivery fee + platform fee dekh ke bhi order kar diya? Respect the delusion 💀',
      'Aaj ₹{amount} gaye, kal dost ke tiffin pe nazar rakhega.'
    ],
    travel: [
      '₹{amount} cab/auto mein? 500 meter chal leta toh steps bhi pure hote aur paise bhi bachte.',
      'Surge pricing dekh ke bhi book kar diya—Ambani energy, student bank balance.'
    ],
    shopping: [
      '₹{amount} ki shopping! "Add to cart" tera cardio ban chuka hai bro.',
      'Sale ka tag dekh ke ₹{amount} uda diye, jabki zaroorat ₹0 ki thi.'
    ],
    fun: [
      '₹{amount} masti mein! Memories priceless hain, par EMI real hai dost.',
      'Weekend vibe full hai, bas Monday ko wallet kholne ki himmat rakhna.'
    ],
    other: [
      '₹{amount} gayab! UPI PIN daalne mein 1 second lagta hai, kamane mein 10 ghante.',
      'Chota chota ₹{amount} milke hi mahine ke end mein "account balance ₹17.40" banta hai.'
    ],
  },
  mummy: {
    chai: [
      '₹{amount} ki bahar ki chai?! Ghar mein adrak wali chai free mein nahi dikhti tujhe?',
      'Is ₹{amount} mein poore hafte ki doodh ki thaili aa jati. Sudhar ja!'
    ],
    food: [
      '₹{amount} ka bahar ka kachra! Ghar pe mast dal-chawal aur bhindi bani thi, par nawab ko toh pizza chahiye.',
      'Roz roz Zomato mangwa ke pet aur jeb dono kharab kar raha hai tu.'
    ],
    travel: [
      'Humare zamane mein log paidal college jaate the, aur tum ₹{amount} auto mein uda rahe ho!',
      'Thoda jaldi uth jaaya kar, toh cab pe ₹{amount} na kharchne pade.'
    ],
    shopping: [
      'Itne kapde almari mein bhare hain, phir bhi ₹{amount} ka naya saman? Paisa ped pe nahi ugta!',
      'Online parcel wala ab toh ghar ka member lagne laga hai.'
    ],
    fun: [
      '₹{amount} picture dekhne mein uda diye? Padhai-likhai pe dhyan de le thoda!',
      'Dosto ke chakkar mein hi tera sara pocket money khatam hota hai.'
    ],
    other: [
      '₹{amount} kahan gayab kiye? Hisab likh ke rakha kar warna pocket money band!',
      'Ek ek rupaya bachao beta, shaadi aur future ke liye kaam aayega.'
    ],
  },
  shark: {
    chai: [
      '₹{amount} caffeine burn! Teri unit economics bilkul negative hai. For that reason, I am OUT.',
      'Agar tu chai pe ₹{amount} spend karega toh tera personal runway 12 din mein khatam hai.'
    ],
    food: [
      '₹{amount} on food delivery? Yeh koi scalability nahi hai, yeh pure cash burn hai!',
      'Customer acquisition nahi, tu khud Zomato ka lifetime value ban chuka hai.'
    ],
    travel: [
      '₹{amount} logistics cost! Tera commute ROI bilkul zero dikh raha hai mujhe.',
      'Margin improve karne ke liye metro pakad, warna valuation gir jayegi.'
    ],
    shopping: [
      '₹{amount} inventory add kar li bina revenue badhaye? Yeh dhandha band kar de!',
      'Impulsive capex ₹{amount} — board of directors (tera wallet) khush nahi hai.'
    ],
    fun: [
      '₹{amount} entertainment burn rate! Jab tak savings 20% nahi hoti, party pivot kar.',
      'High burn, zero moat. Apna budget restructure kar!'
    ],
    other: [
      '₹{amount} unaccounted leakage! Audit karo warna mahine ke end mein bankruptcy pakki hai.',
      'Burn rate control mein lao, warna series-B (dost se udhar) raise karna padega.'
    ],
  },
};

export function generateRoast({ amount, category, mode = 'bestie', budgetRatio = 0.4, hour = new Date().getHours() }) {
  const safeMode = ROAST_TEMPLATES[mode] ? mode : 'bestie';
  const pool = ROAST_TEMPLATES[safeMode][category] || ROAST_TEMPLATES[safeMode].other;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  let text = pick.replace(/\{amount\}/g, Number(amount).toLocaleString('en-IN'));

  if (hour >= 23 || hour < 4) {
    text += ' (Raat ko phone band karke so ja, midnight cravings mehengi padti hain!)';
  } else if (budgetRatio >= 0.9) {
    text += ' ⚠️ Warning: Budget 90%+ khatam ho chuka hai!';
  }
  return text;
}

export function getBrokeStatus(spent, budget) {
  if (budget <= 0) return { label: 'Setup Budget', tone: 'neutral', pct: 0 };
  const pct = Math.round((spent / budget) * 100);
  if (pct < 45) return { label: 'Chill Mode 😎', tone: 'safe', pct };
  if (pct < 75) return { label: 'Careful Bro 👀', tone: 'warn', pct };
  if (pct < 100) return { label: 'Broke Alert 🚨', tone: 'danger', pct };
  return { label: 'Kidney Danger 💀', tone: 'critical', pct };
}

export function getWrappedPersona(expenses) {
  if (!expenses.length) {
    return { title: 'Fresh Start Legend ✨', subtitle: 'Abhi tak koi kharcha log nahi hua' };
  }
  const totals = {};
  expenses.forEach((e) => {
    totals[e.category] = (totals[e.category] || 0) + Number(e.amount);
  });
  const topCat = Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || 'other';
  const map = {
    chai: { title: 'Certified Caffeine Paglu ☕', subtitle: 'Tapri aur cafe dono teri wajah se chal rahe hain' },
    food: { title: 'Zomato Platinum VIP 🍔', subtitle: 'Delivery bhaiya bhi tujhe naam se jaanta hai' },
    travel: { title: 'Surge Pricing King 🛵', subtitle: 'Paidal chalna tere dictionary mein nahi hai' },
    shopping: { title: 'Cart Checkout Ninja 🛍️', subtitle: '"Last piece left" dekh ke pighal jaate ho' },
    fun: { title: 'Main Character Energy 🎬', subtitle: 'Vibes 100%, savings thodi kamzor' },
    other: { title: 'Mystery Spender 💸', subtitle: 'Paise kahan gaye, RBI bhi confuse hai' },
  };
  return map[topCat] || map.other;
}

export const STUDENT_DEALS = [
  {
    id: 'deal-1',
    brand: 'Zomato Student Pass',
    offer: 'Flat ₹75 OFF on orders above ₹199',
    tag: 'Food Affiliate',
    code: 'BROCHECK75',
    badge: 'Popular',
  },
  {
    id: 'deal-2',
    brand: 'Third Wave / Blue Tokai',
    offer: '20% Cashback on UPI via Student ID',
    tag: 'Coffee Perk',
    code: 'CHAISAVE20',
    badge: 'New',
  },
  {
    id: 'deal-3',
    brand: 'BookMyShow Tuesday',
    offer: 'Buy 1 Get 1 up to ₹150 OFF',
    tag: 'Weekend Deal',
    code: 'BROBOGO',
    badge: 'Hot',
  },
];
