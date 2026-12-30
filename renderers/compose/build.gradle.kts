plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}

subprojects { group = "xtmd" }

// A test always runs: it is never "up to date", nor its result one kept from another run. The tests read what Gradle isn't told of:
// the native libraries, the compiler, and pages all over the repository. What is compiled is kept, and Gradle knows what that needs.
allprojects {
    tasks.withType<Test>().configureEach {
        outputs.upToDateWhen { false }
        outputs.cacheIf("the tests read more than their declared inputs") { false }
    }
}
