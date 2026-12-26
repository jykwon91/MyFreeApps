import { JD_READ_LONG_RUNNING_MS } from "@myjobhunter/api-client/constants/addApplicationForm";
import { useCreateApplicationMutation, useExtractJdFromUrlMutation, useParseJobDescriptionMutation } from "@myjobhunter/api-client/store/applicationsApi";
import { useCompanyResolver } from "@myjobhunter/api-client/hooks/useCompanyResolver";
import { useListCompaniesQuery } from "@myjobhunter/api-client/store/companiesApi";
import type { AddApplicationFormValues } from "@myjobhunter/api-client/types/application/add-application-form-values";
import type { ExtractedCompanyHints } from "@myjobhunter/api-client/types/application/extracted-company-hints";
import type { ReadCompanyOutcome } from "@myjobhunter/api-client/types/application/read-company-outcome";
import type { ReviewCompanyState } from "@myjobhunter/api-client/types/application/review-company-state";
import type { Company } from "@myjobhunter/api-client/types/company";
import { addApplicationFormProblems } from "@myjobhunter/api-client/utils/addApplicationFormProblems";
import { buildApplicationCreateRequest } from "@myjobhunter/api-client/utils/buildApplicationCreateRequest";
import { companyNameProblem } from "@myjobhunter/api-client/utils/companyNameProblem";
import { describeExtractError } from "@myjobhunter/api-client/utils/describeExtractError";
import { emptyAddApplicationFormValues } from "@myjobhunter/api-client/utils/emptyAddApplicationFormValues";
import { isAuthRequiredError } from "@myjobhunter/api-client/utils/isAuthRequiredError";
import { isJobPostingUrl } from "@myjobhunter/api-client/utils/isJobPostingUrl";
import { prefillFromExtract } from "@myjobhunter/api-client/utils/prefillFromExtract";
import { rateLimitedMessage } from "@myjobhunter/api-client/utils/rateLimitedMessage";
import { prefillFromParse } from "@myjobhunter/api-client/utils/prefillFromParse";
import { clientRefusalMessage } from "@myjobhunter/api-client/utils/clientRefusalMessage";
import { typedCompany } from "@myjobhunter/api-client/utils/typedCompany";
import { jobDescriptionLengthProblem, jobLinkLengthProblem } from "@myjobhunter/api-client/utils/jobSourceProblems";
import { useLeaveWhenSaved, useToast } from "@platform/mobile";
import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import { ADD_APPLICATION_MESSAGES as MESSAGES } from "../../constants/addApplication";
import { htmlTextContent } from "../../lib/htmlTextContent";
import { createFailure } from "../../lib/writeFailure";
import { urlHostname } from "../../lib/urlHostname";
import type { AddApplicationReading } from "../../types/AddApplicationReading";
import type { AddApplicationReview } from "../../types/AddApplicationReview";
import type { AddApplicationSource } from "../../types/AddApplicationSource";

/**
 * Adding an application, as the website's Add application dialog does it: read a link or pasted
 * text into the form (matching its company), or choose the company and type the rest, then review
 * and save. A company that isn't tracked yet is only added by Save, so leaving adds nothing. Reading's failures are said in `failure`, a banner above the form; saving's
 * are toasted, as the website toasts them. Nothing runs on once the screen has gone.
 */
export function useAddApplicationFlow() {
  const { showToast } = useToast();
  // Starts loading the companies as the screen opens; matching waits for them (useCompanyResolver).
  useListCompaniesQuery();
  const { resolveReadCompany, companyIdForSave } = useCompanyResolver(urlHostname);
  const [extractJdFromUrl] = useExtractJdFromUrlMutation();
  const [parseJobDescription] = useParseJobDescriptionMutation();
  const [createApplication] = useCreateApplicationMutation();
  const { isLeaving, leave } = useLeaveWhenSaved("/applications");

  const [source, setSourceState] = useState<AddApplicationSource>("url");
  const [urlValue, setUrlValue] = useState("");
  const [textValue, setTextValue] = useState("");
  const [reading, setReading] = useState<AddApplicationReading>(null);
  const [isLongRunning, setIsLongRunning] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // Null until the source is read, or a company is chosen for one typed in by hand.
  const [review, setReview] = useState<AddApplicationReview | null>(null);
  const [values, setValues] = useState<AddApplicationFormValues>(emptyAddApplicationFormValues);
  const [submittedJdText, setSubmittedJdText] = useState("");
  const [hasTried, setHasTried] = useState(false);
  // Whether anything on the review form was changed by hand since it was read; Back from it asks first then.
  const [hasReviewEdits, setHasReviewEdits] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // False once the screen has gone, so a read that finishes later doesn't fill a form nobody
  // sees; the read itself is aborted then.
  const isMounted = useRef(true);
  const inFlightRead = useRef<{ abort: () => void } | null>(null);

  const problems = addApplicationFormProblems(values);
  const textError = jobDescriptionLengthProblem(textValue) ?? null;
  const isDirty = urlValue.trim() !== "" || textValue.trim() !== "" || review !== null;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      inFlightRead.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!reading) return;
    const timer = setTimeout(() => setIsLongRunning(true), JD_READ_LONG_RUNNING_MS);
    return () => clearTimeout(timer);
  }, [reading]);

  function setSource(next: AddApplicationSource): void {
    // The sign-in notice explains the text tab; anywhere else it's out of place.
    if (next !== "text") setBlockedNotice(null);
    setFailure(null);
    setSourceState(next);
  }

  function startReading(kind: Exclude<AddApplicationReading, null>): void {
    setFailure(null);
    setBlockedNotice(null);
    setIsLongRunning(false);
    setReading(kind);
  }

  function prefill(next: Partial<AddApplicationFormValues>): void {
    setHasReviewEdits(false);
    setValues({ ...emptyAddApplicationFormValues(), ...next });
  }

  function readFailureMessage(outcome: Extract<ReadCompanyOutcome, { kind: "failed" }>): string {
    if (outcome.reason === "listUnavailable") return MESSAGES.couldntLoadCompanies;
    return companyNameProblem(outcome.company.name) ?? MESSAGES.couldntAddCompany;
  }

  /** The company a read posting names: tracked, new (added on Save), or left to fix. Null once the screen has gone. */
  async function resolveCompany(name: string | null, hints: ExtractedCompanyHints): Promise<ReviewCompanyState | null> {
    const outcome = await resolveReadCompany(name, hints, () => isMounted.current);
    if (outcome.kind === "stale") return null;
    if (outcome.kind === "failed") {
      setFailure(readFailureMessage(outcome));
    }
    return outcome.company;
  }

  function linkProblem(url: string): string | null {
    if (!isJobPostingUrl(url)) return MESSAGES.notALink;
    return jobLinkLengthProblem(url) ?? null;
  }

  async function readLink(link: string = urlValue): Promise<void> {
    const url = link.trim();
    if (!url || reading) return;
    const problem = linkProblem(url);
    if (problem) {
      setFailure(problem);
      return;
    }
    setUrlValue(url);
    startReading("url");
    const request = extractJdFromUrl({ url });
    inFlightRead.current = request;
    try {
      const result = await request.unwrap();
      if (!isMounted.current) return;
      const company = await resolveCompany(result.company, { website: result.company_website, logoUrl: result.company_logo_url });
      if (!company) return;
      prefill(prefillFromExtract(result, htmlTextContent));
      setReview({ sourceUrl: result.source_url, summary: result.summary, company });
    } catch (error) {
      if (!isMounted.current) return;
      if (isAuthRequiredError(error)) {
        setSourceState("text");
        setBlockedNotice(MESSAGES.linkBlocked);
      } else {
        setFailure(`${MESSAGES.couldntAutoFill} ${describeExtractError(error)}`);
      }
    } finally {
      inFlightRead.current = null;
      if (isMounted.current) setReading(null);
    }
  }

  /** Reads the link on the clipboard straight away. Anything else there leaves the typed link alone. */
  async function pasteLink(): Promise<void> {
    if (reading) return;
    let pasted: string;
    try {
      pasted = (await Clipboard.getStringAsync()).trim();
    } catch {
      if (isMounted.current) setFailure(MESSAGES.couldntReadClipboard);
      return;
    }
    if (!isMounted.current) return;
    if (!pasted) {
      setFailure(MESSAGES.noLinkOnClipboard);
      return;
    }
    await readLink(pasted);
  }

  async function readText(): Promise<void> {
    const text = textValue.trim();
    if (!text || reading || textError) return;
    startReading("text");
    const request = parseJobDescription({ jd_text: text });
    inFlightRead.current = request;
    try {
      const result = await request.unwrap();
      if (!isMounted.current) return;
      const company = await resolveCompany(result.company, {});
      if (!company) return;
      setSubmittedJdText(text);
      prefill(prefillFromParse(result));
      setReview({ sourceUrl: null, summary: result.summary, company });
    } catch (error) {
      if (isMounted.current) setFailure(rateLimitedMessage(error, "jobPosting") ?? MESSAGES.couldntReadText);
    } finally {
      inFlightRead.current = null;
      if (isMounted.current) setReading(null);
    }
  }

  /**
   * From the company picker. Typing it in by hand starts here: the pick opens the review form,
   * and counts as chosen rather than matched, as on the website.
   */
  function chooseCompany(company: Company): void {
    const kind = review ? "tracked" : "manual";
    const shownCompanyId = review && "companyId" in review.company ? review.company.companyId : null;
    if (shownCompanyId !== company.id) setHasReviewEdits(true);
    setFailure(null);
    const chosen: ReviewCompanyState = { kind, companyId: company.id, name: company.name, logoUrl: company.logo_url };
    setReview((current) => ({ sourceUrl: current?.sourceUrl ?? null, summary: current?.summary ?? null, company: chosen }));
  }

  /** A company typed into the picker, not tracked yet: Save adds it. */
  function addTypedCompany(name: string): void {
    setFailure(null);
    setHasReviewEdits(true);
    const added = typedCompany(name);
    setReview((current) => ({ sourceUrl: current?.sourceUrl ?? null, summary: current?.summary ?? null, company: added }));
  }

  /**
   * Back from the review step: the source step again, with the link or text still in it. What the
   * abandoned read filled in goes, so it can't be saved under whatever is chosen or read next.
   */
  function backToSource(): void {
    setFailure(null);
    setReview(null);
    setHasReviewEdits(false);
    setValues(emptyAddApplicationFormValues());
    setSubmittedJdText("");
  }

  function edit<Field extends keyof AddApplicationFormValues>(field: Field, value: AddApplicationFormValues[Field]): void {
    setHasReviewEdits(true);
    setValues((current) => ({ ...current, [field]: value }));
  }

  /** Saving's failures are toasted, as on the website, where the button that was pressed is. */
  /** Null is a save a cache reset called off, which has nobody left to tell. */
  function saveFailed(message: string | null): void {
    if (message) showToast(message, "error");
  }

  async function save(): Promise<void> {
    setHasTried(true);
    if (!review || isSaving || Object.keys(problems).length > 0) return;
    setFailure(null);
    setIsSaving(true);
    try {
      let companyId: string | null;
      const nameProblem = review.company.kind === "autoCreateFailed" ? companyNameProblem(review.company.name) : undefined;
      if (nameProblem) {
        saveFailed(nameProblem);
        return;
      }
      try {
        // Not stopped by leaving: a company added here always gets its application.
        companyId = await companyIdForSave(review.company);
      } catch (error) {
        if (isMounted.current) saveFailed(clientRefusalMessage(error, MESSAGES.couldntAddCompany));
        return;
      }
      if (!companyId) {
        saveFailed(MESSAGES.companyRequired);
        return;
      }
      try {
        await createApplication(buildApplicationCreateRequest(values, { companyId, sourceUrl: review.sourceUrl, jdText: submittedJdText })).unwrap();
      } catch (error) {
        if (isMounted.current) saveFailed(createFailure(error, { failed: MESSAGES.couldntSave, checkWhere: MESSAGES.checkWhere }));
        return;
      }
      showToast(MESSAGES.added);
      leave();
    } finally {
      if (isMounted.current) setIsSaving(false);
    }
  }

  return {
    source,
    setSource,
    urlValue,
    setUrlValue,
    textValue,
    setTextValue,
    textError,
    reading,
    isLongRunning,
    blockedNotice,
    failure,
    review,
    values,
    edit,
    errors: hasTried ? problems : {},
    isSaving,
    isLeaving,
    isDirty,
    hasReviewEdits,
    readLink,
    pasteLink,
    readText,
    chooseCompany,
    addTypedCompany,
    backToSource,
    save,
  };
}
