# Rebuilding the Atlas runtimes

Vermillion Atlas runs two independent C engines in browser workers:

- Java: Cubitect/cubiomes at `e61f90580cbdd883214a8054670dacae655e59c0`.
- Bedrock: FragrantResult186/cubiomes-bedrock at `b790b76f54fdd3afd1cb99674eb3fea1923a1bd7`.

Both are MIT-licensed. The generated JavaScript and WebAssembly files are bundled under `runtime/`; the browser does not contact either repository.

Install and activate Emscripten `4.0.23`, then run from the repository root:

```powershell
./scripts/build-atlas-wasm.ps1 -EmsdkPath C:/path/to/emsdk
```

For an already checked-out source tree, pass `-JavaSource` and `-BedrockSource`. The script refuses a checkout whose exact commit does not match the pinned revision. It writes the toolchain, revisions and output SHA-256 values to `runtime/SHA256SUMS.txt`.

The Bedrock engine is a separate, community reverse-engineered implementation. It is not produced by converting Java output, and it is not a claim of exact parity with every Bedrock release. The UI exposes only versions explicitly mapped by the bridge and labels the Bedrock path experimental.

