// onnxruntime-node 1.17.x is published without its .d.ts files; it re-exports the
// public API of onnxruntime-common (InferenceSession, Tensor, ...), which ships types.
declare module "onnxruntime-node" {
  export * from "onnxruntime-common";
}
