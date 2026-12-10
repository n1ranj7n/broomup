// WhatsApp bot copy, verbatim from tatweer/design/design-system.md section 9 (English + Arabic).
// Markdown bold (**x**) from the doc is converted to WhatsApp bold (*x*).
// The Arabic has NOT been proofread by a native speaker yet (design team note): review before demo day.
import { CATEGORY_LABELS, severityKey } from './core/mod.ts';
import type { Category } from './core/mod.ts';

export type Lang = 'en' | 'ar';

const SEVERITY_WORDS: Record<ReturnType<typeof severityKey>, Record<Lang, string>> = {
  minor: { en: 'Minor', ar: 'بسيط' },
  moderate: { en: 'Moderate', ar: 'متوسط' },
  serious: { en: 'Serious', ar: 'خطير' },
  hazard: { en: 'Hazard', ar: 'تهديد بيئي' },
};

export const typeWord = (c: Category, l: Lang) => CATEGORY_LABELS[c][l];
export const severityWord = (sev: number, c: Category, l: Lang) => SEVERITY_WORDS[severityKey(sev, c)][l];

/** Detect Arabic script (design spec C.6). */
export const looksArabic = (text: string) => /[؀-ۿ]/.test(text);

/** Keep refs/phones LTR inside Arabic text (Unicode LRI ... PDI). */
const ltr = (s: string, l: Lang) => (l === 'ar' ? `⁦${s}⁩` : s);

export const copy = {
  // Flow A: report
  A0: (l: Lang) => l === 'ar'
    ? 'مرحباً، أنا برووم أب. أرسل صورة لأي نفايات أو زيت أو قار على الشاطئ وسأوصلها للفريق المختص.'
    : "Hi, I'm BroomUp. Send a photo of any litter, oil or tar on the beach and I'll get it to the right crew.",
  A1: (l: Lang) => l === 'ar'
    ? 'وصلت الصورة، شكراً. الآن اضغط 📎 ثم *الموقع* وأرسل الموقع الذي التقطت فيه الصورة. واتساب يحذف الموقع من الصور، لذلك أحتاجه منفصلاً.'
    : 'Got your photo, thanks. Now tap 📎 then *Location* and send the pin where you took it. WhatsApp removes the location from photos, so I need it separately.',
  A2: (l: Lang) => (l === 'ar' ? 'جارٍ فحص الصورة…' : 'Checking the photo…'),
  A3: (l: Lang, type: string, severity: string, count: number) => {
    if (l === 'ar') {
      const bottles = count > 0 ? `أرى حوالي ${count} من القوارير البلاستيكية.` : 'لا توجد قوارير بلاستيكية في هذه الصورة.';
      return `يبدو أنها *${type}*، بدرجة *${severity}*. ${bottles} أرسل *1* إذا كان ذلك صحيحاً، أو *2* للتعديل.`;
    }
    const bottles = count > 0 ? `I can see about ${count} plastic bottles.` : 'No plastic bottles in this one.';
    return `Looks like *${type}*, *${severity}*. ${bottles} Reply *1* if that's right, *2* to change it.`;
  },
  A4: (l: Lang, ref: string, authority: string) => l === 'ar'
    ? `تم الإبلاغ. رقم البلاغ *${ltr(ref, l)}*. أرسلته إلى ${authority}. سأراسلك عندما يتولاه فريق.`
    : `Reported. Your reference is *${ref}*. I've sent it to ${authority}. I'll message you when a crew is on it.`,
  A4b: (l: Lang) => l === 'ar'
    ? 'ما هو؟ أرسل رقماً: 1 نفايات، 2 قوارير بلاستيكية، 3 زيت أو قار، 4 شبكة صيد، 5 مخلفات ملقاة، 6 شيء آخر'
    : 'What is it? Reply with a number: 1 Litter, 2 Plastic bottles, 3 Oil or tar, 4 Fishing net, 5 Dumped waste, 6 Something else',
  // Screen specs C.3: re-ask size only for oil or tar
  A4size: (l: Lang) => l === 'ar'
    ? 'هل هي بقعة صغيرة أم أكبر من بضعة أمتار؟ أرسل 1 صغيرة، 2 كبيرة.'
    : 'Is it a small patch or more than a few metres? Reply 1 small, 2 large.',
  A5: (l: Lang) => l === 'ar'
    ? 'من فضلك لا تلمسه. الزيت والقار قد يهيّجان الجلد. أبعد الأطفال والحيوانات الأليفة.'
    : "Please don't touch it. Oil and tar can irritate skin. Keep children and pets away.",

  // Flow B: updates
  B1: (l: Lang, ref: string) => (l === 'ar' ? `تم التحقق من البلاغ *${ltr(ref, l)}*. شكراً على دقة ملاحظتك.` : `*${ref}* is verified. Thanks for the sharp eyes.`),
  B2: (l: Lang, ref: string, authority: string) => (l === 'ar' ? `فريق من ${authority} يعمل الآن على البلاغ *${ltr(ref, l)}*.` : `A crew from ${authority} is on *${ref}*.`),
  B3: (l: Lang, ref: string, place: string, link: string | null) => {
    if (l === 'ar') return `تم التنظيف. البلاغ *${ltr(ref, l)}* في ${place} أصبح نظيفاً.${link ? ` صور قبل وبعد: ${link}` : ''}`;
    return `Swept. *${ref}* at ${place} is cleared.${link ? ` Before and after photos: ${link}` : ''}`;
  },
  B5: (l: Lang, ref: string, reason: string) => l === 'ar'
    ? `لم نتمكن من معالجة البلاغ *${ltr(ref, l)}*: ${reason}. يمكنك إرسال صورة جديدة في أي وقت.`
    : `We couldn't act on *${ref}*: ${reason}. Send a new photo any time.`,

  // Edge cases
  noPinReminder: (l: Lang) => (l === 'ar' ? 'هل ما زلت هنا؟ أرسل الموقع وسأكمل بلاغك.' : "Still there? Send the location pin and I'll finish your report."),
  pinOutside: (l: Lang) => l === 'ar'
    ? 'يبدو أن الموقع بعيد عن الساحل. هل يمكنك إرساله مرة أخرى من مكان التقاط الصورة؟'
    : 'That pin looks far from the coast. Can you send it again from where you took the photo?',
  unclear: (l: Lang) => l === 'ar'
    ? 'لم أتمكن من تمييز الصورة. حاول مرة أخرى من مسافة أقرب، مع وضع الشيء في المنتصف.'
    : "I couldn't make out the photo. Try again a little closer, with the item in the middle.",
  videoOrVoice: (l: Lang) => (l === 'ar' ? 'أستطيع قراءة الصور فقط حالياً. أرسل صورة والموقع.' : 'I can only read photos for now. Send a photo and the location pin.'),
  stop: (l: Lang) => l === 'ar'
    ? 'تم. لن تصلك تحديثات أخرى من برووم أب. أرسل صورة في أي وقت للإبلاغ مجدداً.' // not in design doc: translated by tech team, needs review
    : "Done. You won't get more updates from BroomUp. Send a photo any time to report again.",
  langSwitched: (l: Lang) => (l === 'ar' ? 'تم التبديل إلى العربية.' : 'Switched to English.'), // tech team copy, needs review
  // Not in the design doc (tech-team copy): pin with no photo, server error
  needPhotoFirst: (l: Lang) => (l === 'ar' ? 'أرسل صورة أولاً، ثم الموقع.' : 'Send a photo first, then the location pin.'),
  error: (l: Lang) => (l === 'ar' ? 'حدث خطأ من جهتنا. حاول مرة أخرى بعد دقيقة.' : 'Something went wrong on our side. Please try again in a minute.'),
};

/** A4b menu number -> category. 3 = "Oil or tar": keep tar if the AI said tar, else oil sheen. */
export function categoryFromMenu(n: string, aiCategory: Category | null): Category | null {
  switch (n.trim()) {
    case '1': return 'general_litter';
    case '2': return 'plastic_bottles';
    case '3': return aiCategory === 'tar_balls' ? 'tar_balls' : 'oil_sheen';
    case '4': return 'fishing_gear';
    case '5': return 'dumped_waste';
    case '6': return 'other';
    default: return null;
  }
}

/** Rough UAE bounding box. The design asks for a coastline-distance check; we do not have a coastline polygon yet. */
export function insideUae(lat: number, lng: number): boolean {
  return lat >= 22.5 && lat <= 26.4 && lng >= 51.4 && lng <= 56.6;
}
