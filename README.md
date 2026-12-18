# מאגר הידע – ביפון 📱

מערכת ידע פנימית למעבדת תיקונים ועסק סלולר: כרטיסיות ללא הגבלת רמות, עורך עשיר, חיפוש חכם בעברית, תגיות, נעילות עריכה, נוכחות חיה, היסטוריה מלאה – וכל שינוי של עובד עובר אישור מנהל.

- **התקנה:** [docs/SETUP.md](docs/SETUP.md)
- **אפיון טכני ומבנה:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

```bash
npm install
npm run dev        # פיתוח (צריך .env.local, ראו .env.example)
npm run build      # בנייה ל-dist/
```

מבנה הקוד:
```
src/lib/        שכבת נתונים, חיפוש, נעילות/נוכחות, סוגים
src/state/      התחברות ומצב האפליקציה (זמן אמת)
src/components/ תפריט עליון, גריד כרטיסיות, עורך, בלוקים, חיפוש
src/pages/      מסכים
firebase/       חוקי אבטחה (Firestore + Realtime Database)
scripts/        גיבוי
```
