import { describe, expect, it } from "vitest";
import { formatLeft } from "../currency";

describe("formatLeft", () => {
    it.each([
        [1448.25, "S$1,448", "left"],
        [62.99, "S$62", "left"],
        [0, "S$0", "left"],
        [0.4, "S$0", "left"],
        [-0.4, "S$1", "over"],
        [-18.2, "S$19", "over"],
        [-15, "S$15", "over"],
        // Float noise is not a cent
        [-0.0000001, "S$0", "left"],
        [100.0000001, "S$100", "left"],
        [99.9999999, "S$100", "left"],
    ])("%f reads %s %s", (remaining, figure, word) => {
        expect(formatLeft(remaining)).toEqual({ figure, word });
    });
});
