package xtmd.android

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.runAndroidComposeUiTest
import androidx.compose.ui.unit.dp
import java.io.File
import kotlin.math.abs
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import xtmd.android.ffi.Field
import xtmd.android.ffi.Node
import xtmd.android.ffi.Slot
import xtmd.android.ffi.Val
import xtmd.android.widgets.Child
import xtmd.android.widgets.FrameSums
import xtmd.android.widgets.LEAST

/** A frame arranges its children as the browser does (checks/frames/layout.json), and draws them where it says. */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w400dp-h800dp-port-notnight-mdpi")
class FrameTest {
    private val repo = generateSequence(File(System.getProperty("user.dir")!!).absoluteFile) { it.parentFile }
        .first { File(it, "checks/frames/layout.json").exists() }

    private fun JSONArray.floats() = List(length()) { getDouble(it).toFloat() }

    private fun <T> JSONArray.each(f: (JSONObject) -> T) = List(length()) { f(getJSONObject(it)) }

    @Test
    fun aFrameArrangesItsChildrenAsTheSharedCasesSay() {
        val cases = JSONObject(File(repo, "checks/frames/layout.json").readText()).getJSONArray("cases")
        val wrong = cases.each { c ->
            val f = c.getJSONObject("frame")
            val sums = FrameSums(
                across = f.optBoolean("across"),
                align = f.optString("align", "START"),
                narrow = f.optString("narrow", "WRAP"),
                between = f.optBoolean("between"),
                to = if (f.has("to")) f.getInt("to") else null,
                shares = f.optJSONArray("shares")?.floats() ?: emptyList(),
                columns = if (f.has("columns")) f.getInt("columns") else null,
                each = if (f.has("each")) f.getDouble("each").toFloat() else null,
                gap = f.getDouble("gap").toFloat(),
            )
            val kids = c.getJSONArray("children").each { Child(it.getDouble("least").toFloat(), it.getDouble("likes").toFloat()) }
            val at = sums.widths(c.getDouble("room").toFloat(), kids)
            val (places, high) = sums.heights(at, c.getJSONArray("children").each { it.getDouble("height").toFloat() })
            val got = at.zip(places).flatMap { (a, d) -> listOf(a.x, d.y, a.width, d.height) } + high
            val boxes = c.getJSONArray("boxes")
            val want = List(boxes.length()) { boxes.getJSONArray(it).floats() }.flatten() + c.getDouble("height").toFloat()
            if (got.size == want.size && got.zip(want).all { (a, b) -> abs(a - b) < 0.6f }) null else "${c.getString("name")}: $got, not $want"
        }
        assertTrue(cases.length() > 20)
        assertEquals("", wrong.filterNotNull().joinToString("\n"))
    }

    @Test
    fun androidTakesEachWidgetToNeedWhatCoreSays() {
        val said = listOf("blocks", "controls", "gfx", "layout").flatMap { f ->
            Regex("""^extern widget (\w+)(.*?)^\}""", setOf(RegexOption.MULTILINE, RegexOption.DOT_MATCHES_ALL)).findAll(File(repo, "core/$f.xtmdpack").readText()).mapNotNull { w ->
                Regex("""^ {4}least ([\d.]+)(?: for (\w+))?(?: \+ ([\d.]+))?;$""", RegexOption.MULTILINE).find(w.groupValues[2])?.destructured?.let { (width, of, beside) ->
                    "core/${w.groupValues[1]}" to Triple(width.toFloat(), of.ifEmpty { null }, beside.ifEmpty { "0" }.toFloat())
                }
            }
        }.toMap()
        assertTrue(said.size > 15)
        assertEquals(said.toSortedMap().toString(), LEAST.toSortedMap().toString())
    }

    private fun kase(e: String, name: String, values: List<Field> = emptyList()): Val = Val.Case("core/$e", name, values, emptyList())

    private fun node(id: String, widget: String, props: Map<String, Val>, slots: List<Slot> = emptyList()) =
        Node(id, widget, props, slots, emptyList(), emptyList(), emptyList(), null, false)

    private fun label(text: String) = node(text, "core/label", mapOf("value" to V.text(text)))

    private fun press(text: String) = node(text, "core/press", mapOf("label" to V.text(text), "kind" to kase("press_kind", "BUTTON")))

    private fun frame(vararg kids: Node, props: Map<String, Val> = emptyMap()) = node("f", "core/frame", props, listOf(Slot("children", kids.toList())))

    private object Nobody : Host {
        override fun event(id: String, name: String, args: List<Val>) {}
        override fun write(id: String, input: String, value: Val) {}
        override suspend fun writeAway(id: String, input: String, value: Val) {}
        override fun sliderEnds(id: String): SliderEnds? = null
        override fun shade(id: String, cols: Int, rows: Int): IntArray? = null
        override fun entered(id: String) {}
        override fun left(id: String) {}
    }

    private fun drawn(width: Int, node: Node, look: (at: (String) -> androidx.compose.ui.unit.DpRect) -> Unit) = runAndroidComposeUiTest<ComponentActivity> {
        setContent { Box(Modifier.width(width.dp)) { DrawNodes(Drawing(Nobody), listOf(node)) } }
        look { text -> (onNodeWithText(text) as SemanticsNodeInteraction).getUnclippedBoundsInRoot() }
    }

    private val across = "direction" to kase("direction", "ACROSS")

    @Test
    fun aRowWrapsWhereItsChildrenDoNotFit() {
        val row = frame(press("One button"), press("Another one"), press("The third"), props = mapOf(across))
        drawn(390, row) { at -> assertTrue(at("One button").top == at("Another one").top) }
        drawn(160, row) { at -> assertTrue(at("One button").bottom <= at("Another one").top) }
    }

    @Test
    fun aSentenceGivesWayToTheButtonBesideIt() {
        val long = "A long sentence that says what this row is about, and goes on another line where it must"
        val row = frame(label(long), press("Change"), props = mapOf(across, "narrow" to kase("narrow", "KEEP"), "room" to kase("room", "TO", listOf(Field("child", V.num(1))))))
        drawn(288, row) { at ->
            assertTrue("${at(long)} ${at("Change")}", at(long).right <= at("Change").left)
            assertTrue("${at("Change")}", at("Change").right <= 288.5.dp && at("Change").right >= 286.dp)
        }
    }

    @Test
    fun columnsAreEquallyWideOnEveryLine() {
        val grid = frame(press("A"), press("B"), press("C"), props = mapOf("columns" to V.num(2)))
        drawn(300, grid) { at ->
            assertEquals(at("A").left.value, at("C").left.value, 0.6f)
            assertEquals((at("A").right - at("A").left).value, (at("B").right - at("B").left).value, 1f)
            assertEquals(146f, (at("A").right - at("A").left).value, 1f)
            assertTrue(at("C").top >= at("A").bottom)
        }
    }
}
