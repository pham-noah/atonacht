//! Calls into the Kotlin helpers that ship with the Android project (see android/kotlin).
//! On every other platform these are harmless no-ops, so the same commands compile everywhere.

/// Hands today's task list to the home screen widget.
pub fn widget_update(json: &str) -> Result<(), String> {
    imp::widget_update(json)
}

/// Applies the privacy options to the app window: hide it in the recent apps list, block screenshots.
pub fn privacy_set(block_screenshots: bool, hide_in_recents: bool) -> Result<(), String> {
    imp::privacy_set(block_screenshots, hide_in_recents)
}

/// Hand a downloaded APK to Android's package installer. `true` when the installer opened.
/// Android only: no other platform has a package installer to hand it to, and `update_install` says so itself.
#[cfg(target_os = "android")]
pub fn install_apk(path: &str) -> Result<bool, String> {
    imp::install_apk(path)
}

#[cfg(not(target_os = "android"))]
mod imp {
    pub fn widget_update(_json: &str) -> Result<(), String> {
        Ok(())
    }
    pub fn privacy_set(_block: bool, _recents: bool) -> Result<(), String> {
        Ok(())
    }
}

#[cfg(target_os = "android")]
mod imp {
    use jni::objects::{JClass, JObject, JString, JValue};
    use jni::{JNIEnv, JavaVM};

    const PKG: &str = "app.atonacht.notes";

    /// Runs `f` with a JNI environment and the Android application context.
    ///
    /// `helper` is the name the person would recognise, because a JNI failure has to say which one broke: "The
    /// Android helper threw an error" named nothing and cost a day (see android/proguard-additions.pro).
    fn with_context<T>(
        helper: &str,
        f: impl FnOnce(&mut JNIEnv, &JObject) -> Result<T, jni::errors::Error>,
    ) -> Result<T, String> {
        let cx = ndk_context::android_context();
        // SAFETY: ndk-context hands out the process-wide JavaVM and application Context pointers set up when the app started.
        let vm = unsafe { JavaVM::from_raw(cx.vm().cast()) }.map_err(|e| e.to_string())?;
        let context = unsafe { JObject::from_raw(cx.context().cast()) };
        let mut env = vm.attach_current_thread().map_err(|e| e.to_string())?;
        let out = f(&mut env, &context);
        if env.exception_check().unwrap_or(false) {
            let thrown = describe_pending(&mut env);
            return Err(format!("The {helper} helper threw {thrown}"));
        }
        out.map_err(|e| format!("The {helper} helper could not be called: {e}"))
    }

    /// The exception a helper left behind, in words worth reading: `java.lang.NoSuchMethodError: …`.
    ///
    /// The stack goes to logcat as well, but the person sees a toast, so the class and message travel with it.
    fn describe_pending(env: &mut JNIEnv) -> String {
        let _ = env.exception_describe();
        let thrown = env.exception_occurred().ok();
        let _ = env.exception_clear(); // calling into Java with the exception still pending is refused
        let Some(t) = thrown else {
            return "an exception with no message".into();
        };
        let no_message = || "an exception with no message".to_string();
        let Ok(value) = env.call_method(&t, "toString", "()Ljava/lang/String;", &[]) else {
            return no_message();
        };
        let Ok(obj) = value.l() else { return no_message() };
        let text = JString::from(obj);
        // The JavaStr borrows both the environment and the JString, so it is turned into owned text in its own statement.
        let owned = env
            .get_string(&text)
            .ok()
            .map(|s| s.to_string_lossy().into_owned());
        owned.unwrap_or_else(no_message)
    }

    /// App classes aren't visible to FindClass on a native thread, so load them through the app's own class loader.
    fn load_class<'a>(env: &mut JNIEnv<'a>, context: &JObject, name: &str) -> Result<JClass<'a>, jni::errors::Error> {
        let loader = env.call_method(context, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])?.l()?;
        let jname = env.new_string(format!("{PKG}.{name}"))?;
        let class = env
            .call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&jname)])?
            .l()?;
        Ok(JClass::from(class))
    }

    pub fn widget_update(json: &str) -> Result<(), String> {
        with_context("widget", |env, context| {
            let class = load_class(env, context, "WidgetBridge")?;
            let arg = env.new_string(json)?;
            env.call_static_method(
                class,
                "update",
                "(Landroid/content/Context;Ljava/lang/String;)V",
                &[JValue::Object(context), JValue::Object(&arg)],
            )?;
            Ok(())
        })
    }

    pub fn privacy_set(block: bool, recents: bool) -> Result<(), String> {
        with_context("privacy", |env, context| {
            let class = load_class(env, context, "PrivacyBridge")?;
            env.call_static_method(
                class,
                "set",
                "(Landroid/content/Context;ZZ)V",
                &[JValue::Object(context), JValue::Bool(block as u8), JValue::Bool(recents as u8)],
            )?;
            Ok(())
        })
    }

    pub fn install_apk(path: &str) -> Result<bool, String> {
        with_context("update installer", |env, context| {
            let class = load_class(env, context, "UpdateInstaller")?;
            let arg = env.new_string(path)?;
            let opened = env.call_static_method(
                class,
                "install",
                "(Landroid/content/Context;Ljava/lang/String;)Z",
                &[JValue::Object(context), JValue::Object(&arg)],
            )?;
            Ok(opened.z().unwrap_or(false))
        })
    }
}
