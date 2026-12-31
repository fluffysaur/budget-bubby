import { describe, expect, it } from "vitest";
import { SCARF_COLOURS, profileColourFor, scarfFor } from "../personalColours";

const alex = { id: "a", profile_colour: null as string | null };
const sam = { id: "b", profile_colour: null as string | null };

describe("profileColourFor", () => {
    it("tells partners apart by roster order until they pick", () => {
        const members = [alex, sam];
        expect(profileColourFor(alex, members)).toBe("lilac");
        expect(profileColourFor(sam, members)).toBe("honey");
    });

    it("starts someone on their own without a scarf", () => {
        expect(profileColourFor(alex, [alex])).toBe("none");
        expect(scarfFor(alex, [alex])).toBeUndefined();
    });

    it("uses the member's own pick, solo or paired", () => {
        const picked = { ...alex, profile_colour: "ocean" };
        expect(scarfFor(picked, [picked])).toBe(SCARF_COLOURS.ocean);
        expect(scarfFor(picked, [picked, sam])).toBe(SCARF_COLOURS.ocean);
    });

    it("lets both partners wear the same colour", () => {
        const members = [
            { ...alex, profile_colour: "honey" },
            { ...sam, profile_colour: "honey" },
        ];
        expect(members.map((m) => profileColourFor(m, members))).toEqual([
            "honey",
            "honey",
        ]);
    });

    it("takes the scarf off for None, even in a couple", () => {
        const bare = { ...alex, profile_colour: "none" };
        expect(scarfFor(bare, [bare, sam])).toBeUndefined();
    });

    it("falls back to the default for a colour this version doesn't know", () => {
        const newer = { ...alex, profile_colour: "tangerine" };
        expect(profileColourFor(newer, [newer, sam])).toBe("lilac");
    });

    it("works before the column exists in the database", () => {
        expect(profileColourFor({ id: "a" }, [{ id: "a" }, { id: "b" }])).toBe(
            "lilac",
        );
    });

    it("gives nobody a scarf when the member is unknown", () => {
        expect(profileColourFor(null, [alex, sam])).toBe("none");
        expect(profileColourFor({ id: "x" }, [alex, sam])).toBe("none");
    });
});
