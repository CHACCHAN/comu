// car モジュールの出口。外からは、ここが出しているものだけを使う。
// 「車が家にあるか」を、管理者が選んだカメラの絵から決める。持つテーブルは car_watch・car_references。
// 絵の特徴を取るのは vision、カメラの 1 枚を取るのは homeassistant、カメラの一覧は cameras（どれも ports。中身は app.ts が渡す）。

export type { CarCamera, CarPorts } from "./ports";
export { type CarOptions, createCar } from "./routes";
