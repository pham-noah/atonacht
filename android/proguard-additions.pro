# Called only from Rust, by name, over JNI (see src-tauri/src/android_bridge.rs).
#
# R8 cannot see a call made through a string, so on a release build it keeps the class and throws its methods away:
# the class descriptor survives, `UpdateInstaller.install` does not. That is what 0.4.0 shipped — "Install" answered
# "The Android helper threw an error" (NoSuchMethodError), the home screen widget stopped updating and the privacy
# toggles did nothing, while every debug build was fine.
#
# Only the three @JvmStatic methods Rust calls by name need this. TaskListWidget and TaskListService are named in the
# manifest, so R8 keeps those on its own.
#
# `__PACKAGE__` is replaced with the app's package by scripts/apply-android.sh, the same way the Kotlin sources are.
-keep class __PACKAGE__.WidgetBridge { *; }
-keep class __PACKAGE__.PrivacyBridge { *; }
-keep class __PACKAGE__.UpdateInstaller { *; }
