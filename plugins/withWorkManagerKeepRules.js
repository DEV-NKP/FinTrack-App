const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo SDK 58 + AGP 9 + R8 full mode strips the no-arg constructor of
 * androidx.work.impl.WorkDatabase_Impl (Room generated class used by WorkManager).
 * This causes an immediate startup crash:
 *   java.lang.NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init> []
 * triggered by androidx.startup.InitializationProvider → WorkManagerInitializer.
 *
 * Libraries that pull WorkManager (expo-background-task, expo-notifications,
 * expo-task-manager, etc.) trigger this in release/production builds.
 */
const KEEP_RULES = `
# ---------------------------------------------------------------------------
# WorkManager + Room (Expo SDK 58 / AGP 9 R8 fix)
# Prevents: NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>
# ---------------------------------------------------------------------------
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class androidx.work.impl.** { *; }
-dontwarn androidx.work.impl.**
`;

function withWorkManagerKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.platformProjectRoot;
      const proguardPath = path.join(projectRoot, 'app', 'proguard-rules.pro');

      let content = '';
      if (fs.existsSync(proguardPath)) {
        content = fs.readFileSync(proguardPath, 'utf8');
      }

      if (!content.includes('WorkDatabase_Impl')) {
        content = content.trimEnd() + '\n' + KEEP_RULES + '\n';
        fs.writeFileSync(proguardPath, content, 'utf8');
        console.log('[withWorkManagerKeepRules] Added WorkManager keep rules to proguard-rules.pro');
      } else {
        console.log('[withWorkManagerKeepRules] Keep rules already present');
      }

      return config;
    },
  ]);
}

module.exports = withWorkManagerKeepRules;