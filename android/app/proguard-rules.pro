-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# שמות השגיאות של הכניסה מוצגים באתר
-keepnames class androidx.credentials.exceptions.**
