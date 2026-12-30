package xtmd.android.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import xtmd.android.case
import xtmd.android.ffi.Node
import xtmd.android.ffi.Val
import xtmd.android.field
import xtmd.android.flag
import xtmd.android.inner
import xtmd.android.items
import xtmd.android.length
import xtmd.android.num
import xtmd.android.str
import xtmd.android.textStyle

// The smallest usable width of what is drawn (page 5, "Frames"): each extern's own `least`, added up as the compiler
// adds it, here from the page's real values and the font's real letters.

/** Core's own `least` lines: the width in em, the input whose text is shown, what is drawn around it. A test holds them
 * to core's. */
internal val LEAST: Map<String, Triple<Float, String?, Float>> = mapOf(
    "core/label" to Triple(5f, "value", 0f),
    "core/image" to Triple(3f, null, 0f),
    "core/icon" to Triple(1.25f, null, 0f),
    "core/press" to Triple(5f, "label", 2.1f),
    "core/field" to Triple(8f, null, 0f),
    "core/meter" to Triple(3f, null, 0f),
    "core/slider" to Triple(8f, null, 0f),
    "core/overlay" to Triple(5f, null, 0f),
    "core/paragraph" to Triple(5f, "value", 0f),
    "core/heading" to Triple(10f, null, 0f),
    "core/bullets" to Triple(5f, null, 1.5f),
    "core/item" to Triple(5f, null, 0f),
    "core/quote" to Triple(5f, null, 1.2f),
    "core/code" to Triple(8f, null, 0f),
    "core/math" to Triple(8f, null, 0f),
    "core/table" to Triple(8f, null, 0f),
    "core/footnote" to Triple(5f, null, 1.5f),
    "core/plane" to Triple(8f, null, 0f),
    "core/canvas" to Triple(8f, null, 0f),
)

/** What an extern that says nothing needs, in em. */
private const val UNSAID = 5f

/** What a switch draws beside its text, in em: more than any other press. */
private const val SWITCH = 4.3f

/** What a sentence is made of: a text, not children. */
private val SENTENCE = setOf("words", "bold", "italic", "strike", "link", "code_span", "inline_math", "inline_image", "note_mark", "line_break").map { "core/$it" }.toSet()

private val GROUPS = setOf("core/frame", "core/card", "core/flex", "core/grid")

internal fun Node.slot(name: String): List<Node> = slots.firstOrNull { it.name == name }?.nodes ?: emptyList()

/** A frame's sums from its inputs, lengths in dp. */
internal fun frameSums(d: Node): FrameSums {
    val room = d.props["room"]
    return FrameSums(
        across = d.props["direction"].case() == "ACROSS",
        align = d.props["align"].case() ?: "START",
        narrow = d.props["narrow"].case() ?: "WRAP",
        between = room.case() == "BETWEEN",
        to = room.field("child").num()?.toInt(),
        shares = d.props["shares"].items().map { (it.num() ?: 1.0).toFloat() },
        columns = d.props["columns"].num()?.toInt()?.coerceAtLeast(1),
        each = length(d.props["each"])?.value,
        // core's steps M and L, more where a child is a group of its own
        gap = length(d.props["gap"])?.value ?: if (d.slot("children").any { it.widget in GROUPS }) 16f else 8f,
    )
}

/** The room a card keeps at its edges, its line with it. */
@Composable
internal fun cardEdge(d: Node): Dp = (length(d.props["pad"]) ?: 16.dp) + 1.dp

/** Its smallest usable width, in dp. */
@Composable
internal fun leastOf(d: Node): Float {
    val em = 16f * LocalDensity.current.fontScale
    if (d.failed != null) return UNSAID * em
    val most: @Composable (List<Node>) -> Float = { kids -> var w = 0f; for (k in kids) w = maxOf(w, leastOf(k)); w }
    val edge = 2 * (length(d.props["pad"])?.value ?: 0f)
    val gap = length(d.props["gap"])?.value ?: 0f
    val kids = d.slot("children")
    return when (d.widget) {
        "core/frame" -> {
            val each = ArrayList<Float>()
            for (k in kids) each += leastOf(k)
            edge + frameSums(d).least(each, em)
        }
        "core/card" -> 2 * cardEdge(d).value + most(kids)
        "core/flex" -> {
            var sum = gap * maxOf(0, kids.size - 1)
            for (k in kids) sum += leastOf(k)
            edge + if (d.props["axis"].case() == "X" && !d.props["wrap"].flag()) sum else most(kids)
        }
        "core/grid" -> {
            val n = if (d.props["cols"].case() == "EQUAL") (d.props["cols"].field("count").num() ?: 1.0).toFloat() else 1f
            edge + n * most(kids) + gap * (n - 1)
        }
        "core/sizing", "core/cell" -> most(d.slot("child"))
        "core/overlay" -> most(d.slot("anchor"))
        "core/icon" -> iconSize(d.props["size"].case()).value
        "core/label" -> {
            val size = d.props["size"].case()
            val font = d.props["font"].case()
            val own = lineOf(d.props["value"].str(), size, d.props["weight"].case(), font)
            val high = with(LocalDensity.current) { textStyle(size, null, font).fontSize.toDp().value }
            if (d.props["wrap"].flag(true) || d.props["clip"].flag()) minOf(own, UNSAID * high) else own
        }
        else -> {
            val (width, of, beside) = LEAST[d.widget] ?: Triple(UNSAID, null, 0f)
            val around = em * if (d.widget == "core/press" && d.props["kind"].case() == "SWITCH") SWITCH else beside
            var held = 0f
            if (d.widget != "core/plane" && d.widget != "core/canvas") for (s in d.slots) held = maxOf(held, most(s.nodes.filter { it.widget !in SENTENCE }))
            val text = of?.let { d.props[it].inner() as? Val.Text }
            when {
                // what it holds stands in place of its own text
                held > 0 -> held + around
                text != null -> minOf(width * em, lineOf(text.s, null, null, null)) + around
                else -> width * em + around
            }
        }
    }
}

/** A text on one line, in dp. */
@Composable
private fun lineOf(text: String, size: String?, weight: String?, font: String?): Float {
    val measurer = rememberTextMeasurer()
    val px = measurer.measure(text, textStyle(size, weight, font), softWrap = false, maxLines = 1).size.width
    // a whole pixel more: what Text asks for is rounded up
    return with(LocalDensity.current) { (px + 1).toDp().value }
}

/** Whether a widget can be asked how wide it likes to be: a plane works its own out while it is laid out. */
internal fun canSay(d: Node): Boolean = d.widget != "core/plane" && d.widget != "core/canvas" && d.slots.all { s -> s.nodes.all(::canSay) }
