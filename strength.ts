import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import * as common from "@zxcvbn-ts/language-common";
import * as en from "@zxcvbn-ts/language-en";
const estimator = new ZxcvbnFactory({
  dictionary: { ...common.dictionary, ...en.dictionary },
  graphs: common.adjacencyGraphs,
  translations: en.translations,
});
export function analyze(password: string) {
  const { score, feedback } = estimator.check(password);
  const tips = [
    password.length < 16 && "Aim for at least 16 characters.",
    feedback.warning,
    ...feedback.suggestions,
  ].filter(Boolean);
  return {
    score,
    tips: tips.length ? tips : ["Keep this password unique to one account."],
  };
}
