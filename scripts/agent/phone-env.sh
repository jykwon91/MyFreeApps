# Android and iOS tool paths and device ids for the owner's Mac. Source it:
#   . scripts/agent/phone-env.sh
# ANDROID_AVD and IOS_SIMULATOR default to the first device of each pool. A device check uses the one
# `device-lock.py claim` printed: export its values after sourcing this.
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_AVD="${ANDROID_AVD:-mfa_pixel}"
export IOS_SIMULATOR="${IOS_SIMULATOR:-7D69B85D-1605-4CB9-A315-E4FAF600E7AC}"
