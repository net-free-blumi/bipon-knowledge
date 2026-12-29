# אפליקציית האנדרואיד (גוגל פליי)

האפליקציה (`android/`, מזהה `com.bipon.knowledge`) פותחת את `bipon-1.vercel.app` במסך מלא דרך Chrome (Trusted Web Activity). לכן:
- כל עדכון באתר מופיע באפליקציה מיד, בלי להעלות גרסה חדשה לגוגל פליי.
- הכניסה עם Google וחוקי האבטחה זהים לאתר. לא משתמשים ב-WebView, כי Google חוסמת בו כניסה.
- צריך Chrome (או דפדפן אחר) במכשיר. אנדרואיד 7 ומעלה. האפליקציה לא מבקשת שום הרשאה.

## מסך מלא בלי שורת כתובת
`public/.well-known/assetlinks.json` חייב לכלול את טביעות האצבע (SHA-256) של **כל** מפתחות החתימה שגוגל יצרה לאפליקציה
(Play Console → Protected with Play → Play Store distribution → Manage Play app signing; יכולים להיות שלושה), בנוסף למפתח ההעלאה שכבר שם.
בלי זה האפליקציה עובדת, אבל עם שורת כתובת למעלה.

## גרסה חדשה (רק כשמשנים משהו בתוך `android/`)
1. מעלים את `versionCode` ב-1 ב-`android/app/build.gradle` ודוחפים.
2. GitHub Actions → **Android app** בונה, בודק על 5 אמולטורים, ושומר טיוטת release עם `android-build.zip` (לא חתום).
3. חותמים מחוץ ל-GitHub: `KEY_PASS=… scripts/sign-android.sh <תיקייה> <פלט> bipon-upload.jks`.
4. מעלים את `bipon.aab` ב-Play Console → Testing → Internal testing → Create new release.

מפתח ההעלאה לא נמצא במאגר, ואסור להכניס אותו אליו. אם הוא אבד: באותו מסך של Play app signing, **Request upload key reset**.

## אייקונים
ציור אחד ב-`scripts/icons.mjs`; `node scripts/icons.mjs` מייצר את כולם.
