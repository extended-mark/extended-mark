package xtmd.android

import androidx.activity.ComponentActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.runAndroidComposeUiTest
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import java.io.File
import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** No text is wider in Android's own fonts, at Material's size for a page's text, than the check of FRAMES.md takes
 * it for (tools/frames/texts.json). */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE) // real text measuring (Skia), so widths are a phone's
@Config(sdk = [36], qualifiers = "w400dp-h800dp-port-notnight-mdpi")
class TextWidthsTest {
    private val file = generateSequence(File(System.getProperty("user.dir")!!).absoluteFile) { it.parentFile }
        .map { File(it, "tools/frames/texts.json") }.first { it.exists() }

    @Test
    fun noTextIsWiderThanTheCheckTakesItFor() = runAndroidComposeUiTest<ComponentActivity> {
        val texts = JSONArray(file.readText())
        val wider = mutableListOf<String>()
        var measured = 0
        var most = 0.0 to ""
        setContent {
            val measurer = rememberTextMeasurer(0)
            val style = MaterialTheme.typography.bodyLarge
            val em = with(LocalDensity.current) { style.fontSize.toPx() }
            if (measured == 0) for (i in 0 until texts.length()) {
                val t = texts.getJSONObject(i)
                val said = t.getString("text")
                val weight = if (t.getBoolean("bold")) FontWeight.Bold else FontWeight.Normal
                val width = measurer.measure(said, style.copy(fontWeight = weight), softWrap = false).size.width / em.toDouble()
                val widest = t.getDouble("widest")
                measured++
                if (width / widest > most.first) most = width / widest to said
                // a width is given in whole pixels
                if (width > widest + 1 / em) wider += "$said${if (t.getBoolean("bold")) " (bold)" else ""}: %.2f em, taken for %.2f".format(width, widest)
            }
        }
        waitForIdle()
        println("$measured texts; the closest is \"${most.second}\" at %.0f %%".format(most.first * 100))
        assertTrue("$measured measured", measured > 200)
        assertEquals("", wider.joinToString("\n"))
    }
}
