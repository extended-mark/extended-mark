package xtmd.android.live

import androidx.compose.material3.ColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withContext
import xtmd.android.DeviceZone
import xtmd.android.DocError
import xtmd.android.Externs
import xtmd.android.XtmdDoc
import xtmd.android.XtmdDocState
import xtmd.android.XtmdTheme
import xtmd.android.XtmdWork
import xtmd.android.Snapshot
import xtmd.android.ffi.ExternCall
import xtmd.android.ffi.Measure
import xtmd.android.ffi.Val
import xtmd.android.ffi.Zone
import xtmd.android.live.ffi.Built
import xtmd.android.live.ffi.Diagnostic
import xtmd.android.live.ffi.NativeCompiler
import xtmd.android.live.ffi.PackFile
import xtmd.android.rememberXtmdDocState

/**
 * Extended Mark's live Android target: `XtmdLiveDoc` compiles a document's text on the device as it is
 * edited, and draws it with xtmd-android's `XtmdDoc`. A text that compiles replaces the page, keeping
 * `$state` where its fields still exist. One that doesn't leaves the last page that did, and its
 * errors reach `onError` as [DocError.Compile] and `onDiagnostics`. When to change `source` (each
 * key, a pause, a save) is the host's.
 *
 * The compiler is in libxtmd_android_live.so (xtmd's, core compiled once for the host, the first
 * time a text is compiled). The renderer, xtmd-android, doesn't carry it.
 */

/** The host's compiler: made the first time it is asked for, off the main thread, once. */
object LiveCompiler {
    @Volatile private var made: NativeCompiler? = null

    fun get(): NativeCompiler = made ?: synchronized(this) { made ?: NativeCompiler().also { made = it } }

    /** Builds a text: on a background thread, counted as a page's work ([XtmdWork]) while it runs. */
    suspend fun build(path: String, text: String, packs: List<PackFile> = emptyList(), streaming: Boolean = false): Built =
        XtmdWork.during { withContext(Dispatchers.Default) { get().build(path, text, packs, streaming) } }
}

/** A text to compile, and how. */
private class Asked(val source: String, val path: String, val packs: List<PackFile>, val streaming: Boolean)

/** A diagnostic as one line: `page.xtmd:5:3: there is no …`. */
fun Diagnostic.located(): String = "$file:$line:$column: $message"

/**
 * An Extended Mark document from its text. `path` names it (`page.xtmd` for a document) in its
 * diagnostics, and `packs` are the files of the packs it uses. Everything else is `XtmdDoc`'s:
 * `state` with `onStateChange` controls `$state`, `defaultState` starts the first page, `docState`
 * is the handle.
 *
 * `streaming` says the text is still arriving, as an agent writes it: the page follows it to its last word, and
 * what isn't finished yet is waited for. False with the last of it, which is then compiled as a whole one is.
 */
@Composable
fun XtmdLiveDoc(
    source: String,
    modifier: Modifier = Modifier,
    path: String = "page.xtmd",
    packs: List<PackFile> = emptyList(),
    streaming: Boolean = false,
    state: Map<String, Val>? = null,
    onStateChange: (Map<String, Val>) -> Unit = {},
    defaultState: Map<String, Val> = emptyMap(),
    defaultSnapshot: Snapshot? = null,
    width: String? = null,
    theme: String? = null,
    externs: Map<String, Map<String, Val>> = emptyMap(),
    fns: Map<String, (List<Val>) -> Val?> = emptyMap(),
    widgets: Externs = Externs.None,
    onError: (DocError) -> Unit = {},
    onDiagnostics: (List<Diagnostic>) -> Unit = {},
    onCalls: (List<ExternCall>) -> Unit = {},
    docState: XtmdDocState = rememberXtmdDocState(),
    measure: Measure? = null,
    colors: (dark: Boolean) -> ColorScheme = XtmdTheme::colors,
    zone: Zone = DeviceZone,
) {
    // the last text that compiled, as its IR
    var ir by remember { mutableStateOf<String?>(null) }
    val latestError by rememberUpdatedState(onError)
    val latestDiagnostics by rememberUpdatedState(onDiagnostics)
    // one is compiled at a time, and of those that came meanwhile only the newest: were a text dropped for the one
    // after it, a page written faster than it compiles would never show
    val asked = remember { Channel<Asked>(Channel.CONFLATED) }
    LaunchedEffect(source, path, packs, streaming) { asked.trySend(Asked(source, path, packs, streaming)) }
    LaunchedEffect(asked) {
        for (a in asked) {
            val built = try {
                LiveCompiler.build(a.path, a.source, a.packs, a.streaming)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                latestError(DocError.Compile("the compiler stopped on ${a.path}: ${e.message}"))
                continue
            }
            latestDiagnostics(built.diagnostics)
            val json = built.irJson
            if (json != null) ir = json
            else if (built.errors > 0u) latestError(DocError.Compile(built.why ?: "${a.path} doesn't compile", built.diagnostics.filter { it.severity == "error" }.map { it.located() }))
        }
    }
    XtmdDoc(
        ir = ir,
        modifier = modifier,
        state = state,
        onStateChange = onStateChange,
        defaultState = defaultState,
        defaultSnapshot = defaultSnapshot,
        width = width,
        theme = theme,
        externs = externs,
        fns = fns,
        widgets = widgets,
        onError = onError,
        onCalls = onCalls,
        docState = docState,
        measure = measure,
        colors = colors,
        zone = zone,
    )
}
