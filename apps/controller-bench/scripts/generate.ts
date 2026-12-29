/** Writes the generated sources that type checking and tests import. */
import { compile } from "@inlang/paraglide-js";

import { paraglideOptions } from "../paraglide.config";

await compile(paraglideOptions);
