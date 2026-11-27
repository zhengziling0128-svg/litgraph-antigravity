// C:/Users/97819/litgraph/plugin/node_modules/unpdf/dist/pdfjs-loader.mjs
function createDecoderLoader(e) {
	return async (t) => {
		if (!Object.hasOwn(e, t)) throw Error(`No bundled decoder for ${t}`);
		let { default: n } = await e[t]();
		return n;
	};
}
// C:/Users/97819/litgraph/plugin/node_modules/unpdf/dist/pdfjs-decoders.mjs
const t = createDecoderLoader({
	"jbig2.wasm": () => import("./pdfjs-jbig2-C472ELMD.js"),
	"jbig2_nowasm_fallback.js": () => import("./pdfjs-jbig2_nowasm_fallback-BUYMeSGr.js"),
	"openjpeg.wasm": () => import("./pdfjs-openjpeg-vVfCOlrN.js"),
	"openjpeg_nowasm_fallback.js": () => import("./pdfjs-openjpeg_nowasm_fallback-DSkVxTHQ.js")
});
export { t as loadDecoder };
