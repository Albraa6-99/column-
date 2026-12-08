export interface IslamicReminder {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
}

export const ISLAMIC_REMINDERS: IslamicReminder[] = [
  {
    titleAr: 'تذكير بالقرآن الكريم · لا تهجر وردك',
    titleEn: 'Quran Reminder · Do Not Neglect Your Wird',
    bodyAr:
      'قال الله تعالى: ﴿وَقَالَ الرَّسُولُ يَا رَبِّ إِنَّ قَوْمِي اتَّخَذُوا هَٰذَا الْقُرْآنَ مَهْجُورًا﴾ — بادر الآن بقراءة ولو آيات يسيرة تصلك بكتاب الله.',
    bodyEn:
      'Allah says in Al-Furqan (30): "My Lord, indeed my people have taken this Quran as a thing abandoned." Take a few minutes now to recite a few Ayahs.',
  },
  {
    titleAr: 'موعظة نبوية · تعاهدوا القرآن',
    titleEn: 'Prophetic Reminder · Guard Your Recitation',
    bodyAr:
      'قال رسول الله ﷺ: «تَعاهَدُوا القُرْآنَ، فوالذي نَفْسي بيَدِهِ لَهو أشَدُّ تَفَلُّتًا مِنَ الإبِلِ في عُقُلِها» (متفق عليه).',
    bodyEn:
      'The Prophet (peace be upon him) said: "Keep refreshing your knowledge of the Quran, for it escapes hearts faster than tethered camels." (Bukhari & Muslim)',
  },
  {
    titleAr: 'بشرى لأهل القرآن · شفيعٌ يوم القيامة',
    titleEn: 'Glad Tidings · An Intercessor on the Last Day',
    bodyAr:
      'قال رسول الله ﷺ: «اقْرَءُوا القُرْآنَ فإنَّه يَأْتي يَومَ القِيامَةِ شَفِيعًا لأَصْحابِهِ» (رواه مسلم). افتح مصحفك الآن.',
    bodyEn:
      'The Prophet (peace be upon him) said: "Recite the Quran, for on the Day of Resurrection it will come as an intercessor for its companions." (Muslim)',
  },
  {
    titleAr: 'رفعة الدرجات · اقرأ وارتقِ',
    titleEn: 'Elevated Ranks · Recite and Ascend',
    bodyAr:
      'قال رسول الله ﷺ: «خَيْرُكُمْ مَنْ تَعَلَّمَ القُرْآنَ وَعَلَّمَهُ» (رواه البخاري). لا تدع يومك يمضي دون نصيبٍ من التلاوة.',
    bodyEn:
      'The Prophet (peace be upon him) said: "The best among you are those who learn the Quran and teach it." (Bukhari)',
  },
  {
    titleAr: 'سكينة القلب · ألا بذكر الله تطمئن القلوب',
    titleEn: 'Tranquility of Heart · Remembrance of Allah',
    bodyAr:
      'قال الله تعالى: ﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾ — جدّد إيمانك واطمئن قلبك بتلاوة وردك اليومي الآن.',
    bodyEn:
      'Allah commands in Al-Muzzammil (4): "And recite the Quran with measured recitation." Renew your heart with a few verses now.',
  },
  {
    titleAr: 'فضل الماهر والمتتعتع في القرآن',
    titleEn: 'Double Reward for Effort',
    bodyAr:
      'قال رسول الله ﷺ: «الذي يَقرأُ القُرْآنَ وهو ماهِرٌ به مع السَّفَرَةِ الكِرامِ البَرَرَةِ، والذي يَقرأُ القُرْآنَ ويَتَتَعْتَعُ فيه وهو عليه شاقٌّ له أجرانِ» (متفق عليه).',
    bodyEn:
      'The Prophet (peace be upon him) taught that the one who reads with difficulty receives a double reward. Start reciting now.',
  },
];

export function getIslamicReminderForToday(offset = 0): IslamicReminder {
  const dayNum = Math.floor(Date.now() / 86400000);
  const idx = Math.abs(dayNum + offset) % ISLAMIC_REMINDERS.length;
  return ISLAMIC_REMINDERS[idx];
}
