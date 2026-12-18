# מדריך התקנה – מה צריך לעשות (פעם אחת, כ-20 דקות)

הכל בחינם. לא צריך כרטיס אשראי לשום שלב כאן.

## שלב 1 – יצירת פרויקט Firebase
1. נכנסים ל-https://console.firebase.google.com עם חשבון ה-Gmail של המנהל (`mchb0556706325@gmail.com`).
2. **Create a project** → שם, למשל `bipon-knowledge` → אפשר לכבות Google Analytics → Create.
3. בדף הפרויקט לוחצים על סמל **`</>` (Web)** → שם האפליקציה `web` → **Register app**.
   מוצג קטע קוד עם `firebaseConfig` – **שומרים את הערכים** (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).

## שלב 2 – הפעלת התחברות Google
Build → **Authentication** → Get started → Sign-in method → **Google** → Enable → בוחרים מייל תמיכה → Save.

## שלב 3 – מסד הנתונים Firestore
Build → **Firestore Database** → Create database → מיקום `eur3 (europe-west)` → **Start in production mode** → Create.
אחר כך לשונית **Rules** → מוחקים הכל → מדביקים את כל התוכן של הקובץ [`firebase/firestore.rules`](../firebase/firestore.rules) → **Publish**.

## שלב 4 – Realtime Database (נוכחות ונעילות)
Build → **Realtime Database** → Create Database → מיקום `europe-west1` → **Start in locked mode** → Enable.
- מעתיקים את כתובת המסד שמופיעה למעלה (נראית כמו `https://bipon-knowledge-default-rtdb.europe-west1.firebasedatabase.app`).
- לשונית **Rules** → מוחקים הכל → מדביקים את התוכן של [`firebase/database.rules.json`](../firebase/database.rules.json) → **Publish**.

## שלב 5 – Vercel
1. ב-Vercel: **Add New → Project** → בוחרים את המאגר `bipon-knowledge` → Import.
2. Framework: **Vite** (מזוהה אוטומטית). Build command: `npm run build`, Output: `dist`.
3. **Environment Variables** – מוסיפים 7 משתנים מהערכים של שלב 1 ו-4:

| שם | ערך |
|---|---|
| `VITE_FIREBASE_API_KEY` | apiKey |
| `VITE_FIREBASE_AUTH_DOMAIN` | authDomain |
| `VITE_FIREBASE_PROJECT_ID` | projectId |
| `VITE_FIREBASE_STORAGE_BUCKET` | storageBucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | messagingSenderId |
| `VITE_FIREBASE_APP_ID` | appId |
| `VITE_FIREBASE_DATABASE_URL` | הכתובת משלב 4 |

4. **Deploy**.
5. דומיין: Project → Settings → **Domains** → Add. אפשר כתובת חינמית כמו `bipon-kb.vercel.app` או דומיין שקניתם.

> הערכים של Firebase Web אינם סודיים (הם מופיעים בכל דפדפן). ההגנה האמיתית היא חוקי האבטחה משלבים 3–4.

## שלב 6 – לאשר את הדומיין ב-Firebase (חובה, אחרת ההתחברות נכשלת)
Firebase → Authentication → **Settings** → **Authorized domains** → Add domain → מוסיפים את כתובת האתר (למשל `bipon-kb.vercel.app`, וגם הדומיין המותאם אם יש).

## שלב 7 – כניסה ראשונה
1. נכנסים לאתר עם חשבון המנהל.
2. בדף הבית לוחצים **✨ יצירת תוכן ראשוני** – נוצר כל התוכן מהאפיון.
3. תפריט המשתמש (תמונת הפרופיל) → **ניהול משתמשים** → מוסיפים את כתובות ה-Gmail של העובדים.

זהו. עובדים נכנסים עם Google, וכל שינוי שלהם מגיע אליך למסך **אישור הצעות** (סמל המגש בתפריט העליון).

---

## אופציונלי – גיבוי אוטומטי יומי (חינם, דרך GitHub)
1. Firebase → ⚙️ Project settings → **Service accounts** → **Generate new private key** → יורד קובץ JSON. **לא לשתף אותו ולא להעלות למאגר.**
2. ב-GitHub: המאגר → Settings → Secrets and variables → Actions:
   - לשונית **Secrets** → New secret: שם `FIREBASE_SERVICE_ACCOUNT`, ערך: כל תוכן קובץ ה-JSON.
   - לשונית **Variables** → New variable: שם `BACKUP_ENABLED`, ערך `true`.
3. כל לילה ב-03:00 נשמר גיבוי מלא (נשמר 90 יום) תחת Actions → Nightly backup. אפשר להריץ ידנית עם **Run workflow**.
שחזור: ניהול משתמשים → **שחזור מקובץ גיבוי**.

## פיתוח מקומי (למפתחים)
```bash
npm install
cp .env.example .env.local   # למלא ערכים
npm run dev
```
בדיקה מלאה בלי לגעת בנתונים אמיתיים (Firebase Emulators, דורש Java):
```bash
npx firebase-tools@14 emulators:start --project demo-kb   # חלון אחד
npm run dev:emu                                            # חלון שני
```
