# אפליקציית האנדרואיד (גוגל פליי)

`android/`, מזהה `com.bipon.knowledge`. אפליקציה עצמאית: קבצי האתר (`dist/`) ארוזים בתוכה ונטענים מהמכשיר, בלי Chrome ובלי להוריד את האתר בכל פתיחה. התוכן עצמו מגיע בזמן אמת מ-Firebase, כמו באתר.

- **כניסה עם Google** דרך חלון החשבונות של המכשיר (Credential Manager). האסימון עובר ל-Firebase, וחוקי האבטחה זהים לאתר.
- **עדכונים:** כל `npm run build` (גם ב-Vercel) יוצר `dist/app/latest.json` וקובץ ZIP (`scripts/app-bundle.mjs`). האפליקציה בודקת בכל פתיחה, מורידה ברקע, מאמתת SHA-256 ועוברת לגרסה החדשה בפתיחה הבאה. גרסה שלא עולה שלוש פעמים נפסלת, וחוזרים לגרסה הארוזה.
- **הגשר** (`src/lib/native.ts` ↔ `MainActivity.java`) פתוח רק לכתובת האתר ורק לדף הראשי. שינוי בגשר דורש להעלות את `MIN_NATIVE` ב-`scripts/app-bundle.mjs` ואת `versionCode`.
- **כניסה עם טביעת אצבע** (`AppLock.java`, `src/lib/lock.ts`): רשות, מוצעת פעם אחת אחרי כניסה עם Google וניתנת לשינוי בתפריט המשתמש. החשבון נשאר מחובר, והאפליקציה מסתירה את האתר עד אימות של אנדרואיד (טביעת אצבע, פנים או קוד הנעילה). ננעל בכל פתיחה מחדש ואחרי 5 דקות ברקע. התנתקות מכבה את זה.
- **הדגמה לבודקי גוגל** (`src/lib/demo.ts`): "App review: open demo" במסך הכניסה של האפליקציה. תוכן לדוגמה בלבד, כל התכונות פתוחות (כולל ניהול), בלי חשבון ובלי גישה לשרת: הכל נשמר בזיכרון (`src/lib/fs.ts`) ונמחק בסגירה. מסך חדש שקורא מ-Firestore צריך לייבא מ-`lib/fs`. נועד לסעיף "פרטי הכניסה" ב-Play Console, ולכן אסור להסיר אותו.
- קישורים לאתר (למשל מוואטסאפ) נפתחים בדפדפן ולא באפליקציה, לפי החלטת המשתמש. לכן אין `intent-filter` לכתובת האתר.
- אנדרואיד 7 ומעלה. ההרשאות: אינטרנט וטביעת אצבע, בלי שאלה למשתמש.

## רישום ב-Firebase (בלעדיו הכניסה באפליקציה לא עובדת)
Firebase → Project settings → Your apps → Android, package `com.bipon.knowledge`, ומוסיפים SHA-1 של **כל** מפתח שחותם על האפליקציה:
- מפתח ההעלאה (לקובץ ה-APK הישיר): `87:BF:C1:DE:47:2C:AB:E6:72:71:AB:D5:5A:0F:40:D6:26:28:0F:6A`
- המפתחות של גוגל פליי, אחרי ההעלאה הראשונה: Play Console → Protected with Play → Play Store distribution → Manage Play app signing (יכולים להיות שלושה).

## גרסה חדשה (רק כשמשנים משהו בתוך `android/`)
1. מעלים את `versionCode` ב-1 ב-`android/app/build.gradle` ודוחפים.
2. GitHub Actions → **Android app** בונה, בודק על 5 אמולטורים, ושומר טיוטת release עם `android-build.zip` (לא חתום).
3. חותמים מחוץ ל-GitHub: `KEY_PASS=… scripts/sign-android.sh <תיקייה> <פלט> bipon-upload.jks`.
4. מעלים את `bipon.aab` ב-Play Console → Testing → Internal testing → Create new release.

מפתח ההעלאה לא נמצא במאגר, ואסור להכניס אותו אליו. אם הוא אבד: באותו מסך של Play app signing, **Request upload key reset**.

## אייקונים
ציור אחד ב-`scripts/icons.mjs`; `node scripts/icons.mjs` מייצר את כולם.
