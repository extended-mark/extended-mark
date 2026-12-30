package xtmd.android.widgets

// How a frame arranges its children (page 5, "Frames"): sums alone, no Compose. First how wide each child is and
// which line it goes on, then, once each was measured at its width, where it goes. The web gives this to the browser,
// and egui has it in Rust (widgets/egui/src/frame.rs): checks/frames/layout.json holds the three to one another.

/** The widest a child of a frame that scrolls is, unless it needs more, at a text 16 high. */
internal const val SCROLLED = 320f

/** The least width a child is of use at, and the width it takes where nothing presses it. */
internal class Child(val least: Float, val likes: Float)

/** Where a child goes on its line, and how wide it is. */
internal class Across(val line: Int, val x: Float, val width: Float)

/** A child's top and how high it is. */
internal class Down(val y: Float, val height: Float)

internal class FrameSums(
    val across: Boolean = false,
    val align: String = "START",
    val narrow: String = "WRAP",
    /** The room left over goes between the children, or to one of them, counted from 1. */
    val between: Boolean = false,
    val to: Int? = null,
    val shares: List<Float> = emptyList(),
    val columns: Int? = null,
    /** How wide a child is worth being beside others. */
    val each: Float? = null,
    val gap: Float = 0f,
) {
    /** Whether its children stay on one line which scrolls. */
    val scrolls get() = across && columns == null && shares.isEmpty() && narrow == "SCROLL"

    /** Whether each child is as high as the line it stands on. */
    val fills get() = align == "STRETCH" && (across || columns != null)

    private fun gaps(n: Int) = gap * maxOf(0, n - 1)

    private fun share(k: Int) = shares.getOrElse(k) { 1f }

    /** The room on one line at which each child has what it needs, at its share of it. */
    private fun beside(kids: List<Float>): Float {
        val all = kids.indices.map(::share).sum()
        return (kids.withIndex().maxOfOrNull { (k, w) -> maxOf(w, each ?: 0f) * all / share(k) } ?: 0f) + gaps(kids.size)
    }

    /** How wide the frame is where nothing limits it. */
    fun likes(kids: List<Child>): Float {
        val most = kids.maxOfOrNull { maxOf(it.likes, it.least) } ?: 0f
        return when {
            columns != null -> most * columns + gaps(columns)
            !across -> most
            shares.isNotEmpty() -> (kids.zip(shares).maxOfOrNull { (k, s) -> maxOf(k.likes, k.least) * shares.sum() / s } ?: 0f) + gaps(shares.size)
            each != null -> beside(kids.map { maxOf(it.likes, it.least) })
            else -> kids.map { maxOf(it.likes, it.least) }.sum() + gaps(kids.size)
        }
    }

    /** The smallest usable width of the frame, its children's given. */
    fun least(kids: List<Float>, em: Float): Float {
        val most = kids.maxOrNull() ?: 0f
        return when {
            columns != null -> most * columns + gaps(columns)
            !across -> most
            shares.isNotEmpty() && narrow != "STACK" -> (kids.zip(shares).maxOfOrNull { (k, s) -> k * shares.sum() / s } ?: 0f) + gaps(shares.size)
            narrow == "KEEP" -> kids.sum() + gaps(kids.size)
            narrow == "SCROLL" -> 8 * em
            else -> most
        }
    }

    /** Each child's line, place on it and width, in a frame with [room] between its edges. */
    fun widths(room: Float, kids: List<Child>, scrolled: Float = SCROLLED): List<Across> {
        val n = kids.size
        if (columns != null) {
            val w = maxOf(0f, (room - gaps(columns)) / columns)
            return List(n) { Across(it / columns, (it % columns) * (w + gap), w) }
        }
        if (!across) return kids.mapIndexed { line, k ->
            val own = minOf(maxOf(k.likes, k.least), room)
            when (align) {
                "CENTER" -> Across(line, (room - own) / 2, own)
                "END" -> Across(line, room - own, own)
                else -> Across(line, 0f, room)
            }
        }
        if (shares.isNotEmpty() && narrow != "STACK") {
            val c = shares.size
            val free = maxOf(0f, room - gaps(c))
            val widths = shares.map { free * it / shares.sum() }
            return List(n) { Across(it / c, widths.take(it % c).sum() + gap * (it % c), widths[it % c]) }
        }
        if (each != null && narrow == "WRAP") {
            // equally wide, as many on a line as there is room for
            val least = minOf(maxOf(each, kids.maxOfOrNull { it.least } ?: 0f), room)
            val c = ((room + gap + 0.01f) / (least + gap)).toInt().coerceIn(1, maxOf(1, n))
            val w = (room - gaps(c)) / c
            return List(n) { Across(it / c, (it % c) * (w + gap), w) }
        }
        return when (narrow) {
            "KEEP" -> line(0, room, kept(room, kids), 0)
            "SCROLL" -> {
                var x = 0f
                kids.map { k ->
                    val w = maxOf(minOf(k.likes, scrolled), k.least)
                    Across(0, x, w).also { x += w + gap }
                }
            }
            "STACK" -> {
                if (beside(kids.map { it.least }) <= room + 0.01f) {
                    val all = kids.indices.map(::share).sum()
                    var x = 0f
                    List(n) { k ->
                        val w = (room - gaps(n)) * share(k) / all
                        Across(0, x, w).also { x += w + gap }
                    }
                } else {
                    List(n) { Across(it, 0f, room) }
                }
            }
            else -> {
                // the one that gets the room left over starts from the least it is of use at
                val widths = kids.mapIndexed { k, it -> minOf(if (to == k + 1) it.least else maxOf(it.likes, it.least), room) }
                val out = ArrayList<Across>(n)
                var from = 0
                var line = 0
                while (from < n) {
                    var to = from + 1
                    var used = widths[from]
                    // a hair over is no reason to wrap: widths are measured, and rounded
                    while (to < n && used + gap + widths[to] <= room + 0.01f) used += gap + widths[to++]
                    out += line(line++, room, widths.subList(from, to), from)
                    from = to
                }
                out
            }
        }
    }

    /** The children of one line, the room left over given where the frame says. */
    private fun line(line: Int, room: Float, widths: List<Float>, first: Int): List<Across> {
        val left = maxOf(0f, room - widths.sum() - gaps(widths.size))
        val more = if (between && widths.size > 1) left / (widths.size - 1) else 0f
        var x = 0f
        return widths.mapIndexed { k, w ->
            val width = if (to == first + k + 1) w + left else w
            Across(line, x, width).also { x += width + gap + more }
        }
    }

    /** Children kept on one line: each gives back by its own width where there is too little room, and none goes
     * under what it is of use at. */
    private fun kept(room: Float, kids: List<Child>): List<Float> {
        val free = room - gaps(kids.size)
        val widths = kids.map { maxOf(it.likes, it.least) }.toMutableList()
        if (widths.sum() <= free) return widths
        val held = kids.map { it.likes <= it.least }.toMutableList()
        while (true) {
            val left = free - widths.filterIndexed { i, _ -> held[i] }.sum()
            val likes = kids.filterIndexed { i, _ -> !held[i] }.map { it.likes }.sum()
            var again = false
            for ((i, k) in kids.withIndex()) {
                if (held[i]) continue
                widths[i] = maxOf(0f, k.likes * left / likes)
                if (widths[i] < k.least) {
                    widths[i] = k.least
                    held[i] = true
                    again = true
                }
            }
            if (!again) return widths
        }
    }

    /** Where each child stands down the frame, their heights known, and how high the frame is. */
    fun heights(at: List<Across>, heights: List<Float>): Pair<List<Down>, Float> {
        val lines = (at.maxOfOrNull { it.line } ?: -1) + 1
        val high = FloatArray(lines)
        at.forEachIndexed { k, a -> high[a.line] = maxOf(high[a.line], heights[k]) }
        val tops = FloatArray(lines)
        for (l in 1 until lines) tops[l] = tops[l - 1] + high[l - 1] + gap
        // going down, `align` is about the width
        val by = if (across || columns != null) align else "START"
        val places = at.mapIndexed { k, a ->
            when (by) {
                "CENTER" -> Down(tops[a.line] + (high[a.line] - heights[k]) / 2, heights[k])
                "END" -> Down(tops[a.line] + high[a.line] - heights[k], heights[k])
                "STRETCH" -> Down(tops[a.line], high[a.line])
                else -> Down(tops[a.line], heights[k])
            }
        }
        return places to if (lines == 0) 0f else tops[lines - 1] + high[lines - 1]
    }
}
