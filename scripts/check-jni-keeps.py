#!/usr/bin/env python3
"""Fails when a release APK has lost the Kotlin methods that Rust calls over JNI.

R8 cannot see a call made by name: it keeps `app.atonacht.notes.UpdateInstaller` and drops
`UpdateInstaller.install`, and the only symptom is "The Android helper threw an error" on a phone. 0.3.1 and 0.4.0
both shipped like that, so this check runs on every signed APK before it can be uploaded.

    python3 scripts/check-jni-keeps.py Atonacht-0.4.1-arm64.apk [more.apk ...]
    python3 scripts/check-jni-keeps.py --dexdump /path/to/dexdump Atonacht-0.4.1-arm64.apk

dexdump ships with the Android build tools, which is where the APK was just built, so the check costs a second and
needs no Python packages. Exit code 1 when a method is missing, and it says which class and method.
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

# What Rust calls, verbatim: (class, method). Every one is @JvmStatic in Kotlin, because a call made from another
# language needs a real static method on the class itself — the widget's render() lives in a companion object and is
# reached from Kotlin, not from Rust, so it is not on this list.
REQUIRED = [
    ("WidgetBridge", "update"),
    ("PrivacyBridge", "set"),
    ("UpdateInstaller", "install"),
]
PACKAGE = "app.atonacht.notes"


def find_dexdump(explicit):
    if explicit:
        return explicit
    for env in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        root = os.environ.get(env)
        if not root:
            continue
        bt = os.path.join(root, "build-tools")
        if os.path.isdir(bt):
            for version in sorted(os.listdir(bt), reverse=True):  # newest build tools first
                for name in ("dexdump", "dexdump.exe"):
                    candidate = os.path.join(bt, version, name)
                    if os.path.isfile(candidate):
                        return candidate
    found = shutil.which("dexdump")
    if found:
        return found
    raise SystemExit("dexdump not found: pass --dexdump, or set ANDROID_HOME / ANDROID_SDK_ROOT")


def methods_by_class(dexdump, dex_path):
    """`dexdump -d` writes one block per class; collect the method names inside each."""
    out = subprocess.run([dexdump, "-d", dex_path], capture_output=True, text=True, errors="replace").stdout
    table = {}
    current = None
    for line in out.splitlines():
        m = re.search(r"Class descriptor\s+: '(L[^']+;)'", line)
        if m:
            current = m.group(1)
            table.setdefault(current, set())
            continue
        m = re.search(r"^\s{6}name\s+: '([^']+)'", line)
        if m and current:
            table[current].add(m.group(1))
    return table


def check(apk_path, dexdump):
    table = {}
    with zipfile.ZipFile(apk_path) as z:
        dexes = sorted(n for n in z.namelist() if re.fullmatch(r"classes\d*\.dex", n))
        if not dexes:
            return ["no classes.dex in the APK"]
        with tempfile.TemporaryDirectory() as tmp:
            for name in dexes:
                path = os.path.join(tmp, name)
                with open(path, "wb") as fh:
                    fh.write(z.read(name))
                for cls, methods in methods_by_class(dexdump, path).items():
                    table.setdefault(cls, set()).update(methods)
    missing = []
    for cls, method in REQUIRED:
        descriptor = "L%s/%s;" % (PACKAGE.replace(".", "/"), cls)
        methods = table.get(descriptor)
        if methods is None:
            missing.append("%s.%s — the whole class is gone" % (PACKAGE, cls))
        elif method not in methods:
            missing.append("%s.%s.%s — the class is there, the method is not" % (PACKAGE, cls, method))
    return missing


def main(argv):
    ap = argparse.ArgumentParser(description="Check that the JNI entry points survived R8 in a release APK.")
    ap.add_argument("--dexdump", help="path to dexdump (default: newest one under ANDROID_HOME/build-tools)")
    ap.add_argument("apks", nargs="+")
    args = ap.parse_args(argv)
    dexdump = find_dexdump(args.dexdump)
    bad = 0
    for apk in args.apks:
        missing = check(apk, dexdump)
        if missing:
            bad += 1
            print("FAIL " + apk)
            for line in missing:
                print("  " + line)
        else:
            print("ok   %s: all %d JNI entry points survived" % (os.path.basename(apk), len(REQUIRED)))
    if bad:
        print("\nR8 stripped a method Rust calls by name. Keep it in android/proguard-additions.pro.", file=sys.stderr)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
