import { z } from "zod";
import { requiredText } from "./shared";

export const categoryFormSchema = z.object({
    name: requiredText("Please provide a category name."),
});
