/* إعدادات الموقع: عدّل من هنا ومش محتاج تلمس أي حاجة تانية */
window.SITE_CONFIG = {
  siteName: "عقارات سيدي سالم",
  siteSub: "كفر الشيخ",
  tagline: "شقق وأراضي ومحلات للبيع في سيدي سالم ومركزها",
  whatsapp: "201028782439",
  whatsappDisplay: "0102 878 2439",
  governorate: "كفر الشيخ",
  dataUrl: "data/properties.json",

  types: [
    { v: "apartment", n: "شقة" },
    { v: "villa", n: "منزل / فيلا" },
    { v: "land", n: "أرض" },
    { v: "shop", n: "محل" },
    { v: "office", n: "إداري" }
  ],

  finishes: ["سوبر لوكس", "متشطب", "نصف تشطيب", "محارة", "طوب أحمر", "مفروش"],

  areas: [
    { slug: "sidi-salem", name: "سيدي سالم (المدينة)" },
    { slug: "el-hadady", name: "الحدادي" },
    { slug: "el-salhat", name: "الصالحات" },
    { slug: "el-aysawiya", name: "العيسوية" },
    { slug: "el-masharqa", name: "المشارقة" },
    { slug: "el-balasy", name: "البلاصي" },
    { slug: "el-qasaby", name: "القصابي" },
    { slug: "teida", name: "تيدة" }
  ],

  /* بيانات الريبو اللي الموقع شغال عليه (لوحة التحكم بتستخدمها) */
  admin: { owner: "mohamedsamirgallo", repo: "aqar", branch: "main" }
};
