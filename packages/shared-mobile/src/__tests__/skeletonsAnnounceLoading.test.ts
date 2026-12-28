/// <reference types="node" />
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

const REPO_ROOT = join(__dirname, "../../../..");
const SOURCE_ROOTS = ["apps/mybookkeeper/mobile/src", "apps/mygamingassistant/mobile/src", "apps/myjobhunter/mobile/src", "apps/mylanguagetutor/mobile/src", "apps/myrecipes/mobile/src", "packages/shared-mobile/src"].map((root) => join(REPO_ROOT, root));

/**
 * Files that render a Skeleton outside a LoadingRegion on purpose, and why. Each is shown only
 * where something else already tells a screen reader the screen is loading; wrapping it as well
 * would have the reader say "Loading" again for every row.
 */
const ANNOUNCED_ELSEWHERE: Record<string, string> = {
  "apps/mybookkeeper/mobile/src/features/vendors/VendorSkeletonRow.tsx": "Row; rendered only inside VendorsSkeleton's LoadingRegion and VendorsScreen's load-more LoadingRegion.",
  "apps/mybookkeeper/mobile/src/features/listings/ListingSkeletonRow.tsx": "Row; rendered only inside ListingsSkeleton's LoadingRegion and ListingsScreen's load-more LoadingRegion.",
  "apps/mybookkeeper/mobile/src/features/inquiries/InquiriesSkeleton.tsx": "InquirySkeletonRow, exported from here, is rendered only inside InquiriesSkeleton's LoadingRegion and InquiriesScreen's load-more LoadingRegion.",
  "apps/mybookkeeper/mobile/src/features/applicants/ApplicantsSkeleton.tsx": "ApplicantSkeletonRow, exported from here, is rendered only inside ApplicantsSkeleton's LoadingRegion and the load-more LoadingRegions of the applicants, tenants and leases lists.",
  "apps/mybookkeeper/mobile/src/features/leaseTemplates/LeaseTemplatesSkeleton.tsx": "LeaseTemplateSkeletonRow, exported from here, is rendered only inside LeaseTemplatesSkeleton's LoadingRegion and the template pickers' load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/receipts/ReceiptSkeletonRow.tsx": "Row; rendered only inside ReceiptsSkeleton's LoadingRegion and ReceiptsScreen's load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/welcomeManuals/WelcomeManualsSkeleton.tsx": "WelcomeManualSkeletonRow, exported from here, is rendered only inside WelcomeManualsSkeleton's LoadingRegion and WelcomeManualsScreen's load-more LoadingRegion (PagedListFooter).",
  "packages/shared-mobile/src/components/FactSkeleton.tsx": "Building block: a label line over a value line; rendered only inside the LoadingRegions of the skeletons that use it.",
  "packages/shared-mobile/src/components/FormControlSkeleton.tsx": "Building block: one control of a form skeleton; rendered only inside FormSkeleton's LoadingRegion.",
  "packages/shared-mobile/src/components/FormFieldSkeleton.tsx": "Building block: one field of a form skeleton; rendered only inside FormSkeleton's LoadingRegion.",
  "packages/shared-mobile/src/components/TextLineSkeleton.tsx": "One line of text; rendered only inside the LoadingRegions of the skeletons that stand in for a page of text.",
  "packages/shared-mobile/src/components/SkeletonOver.tsx": "A bar over invisible content; rendered only inside FormSkeleton's LoadingRegion.",
  "apps/mybookkeeper/mobile/src/features/shell/PagedChoicesFooter.tsx": "Row; passed to PagedListFooter, which renders it only inside a load-more LoadingRegion.",
  "apps/mybookkeeper/mobile/src/features/mortgages/MortgageSkeletonRow.tsx": "Row; rendered only inside MortgagesSkeleton's LoadingRegion and MortgagesScreen's load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/utilityPlans/UtilityPlanSkeletonRow.tsx": "Row; rendered only inside UtilityPlansSkeleton's LoadingRegion and UtilityPlansScreen's load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/documents/DocumentSkeletonRow.tsx": "Row; rendered only inside DocumentsSkeleton's LoadingRegion and DocumentsScreen's load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/insurance/PolicySkeletonRow.tsx": "Row; rendered only inside PoliciesSkeleton's LoadingRegion and PoliciesScreen's load-more LoadingRegion (PagedListFooter).",
  "apps/mybookkeeper/mobile/src/features/transactions/TransactionsSkeleton.tsx": "TransactionSkeletonRow, exported from here, is rendered only inside TransactionsSkeleton's LoadingRegion and the load-more LoadingRegions (PagedListFooter) of TransactionsScreen and DrillDownScreen.",
  "apps/mybookkeeper/mobile/src/features/spendingCategories/SpendingCategorySkeletonRow.tsx": "Row; rendered only inside SpendingCategoriesSkeleton's LoadingRegion.",
  "apps/myjobhunter/mobile/src/features/discover/ButtonRowSkeleton.tsx": "Part of a card; rendered only by DiscoveredJobSkeletonCard.",
  "apps/myjobhunter/mobile/src/features/discover/DiscoveredJobSkeletonCard.tsx": "Card; rendered only inside DiscoverJobsSkeleton's LoadingRegion.",
  "apps/myjobhunter/mobile/src/features/discover/SavedSearchSkeletonRow.tsx": "Row; rendered only inside SavedSearchesSection's loading LoadingRegion.",
  "apps/myjobhunter/mobile/src/features/companyDetail/CompanyApplicationSkeletonRows.tsx": "Rows; rendered only inside LoadingRegions: CompanyApplicationsSection's first load and load-more, and CompanyDetailSkeleton.",
  "apps/myjobhunter/mobile/src/features/companyDetail/ResearchSkeleton.tsx": "Rendered inside CompanyResearchSection's and CompanyDetailSkeleton's LoadingRegions, and under ResearchBody's running note, which is announced, beside a busy Run button.",
  "apps/myjobhunter/mobile/src/features/dashboard/BoardCardSkeleton.tsx": "Card; rendered only inside DashboardSkeleton's LoadingRegion.",
  "apps/myjobhunter/mobile/src/features/applications/ApplicationSkeletonRow.tsx": "Row; rendered only inside ApplicationsSkeleton's and ApplicationsListFooter's LoadingRegions.",
  "apps/myjobhunter/mobile/src/features/analyze/AnalysisSkeletonFlags.tsx": "Part of AnalysisSkeleton; rendered only there.",
  "apps/myjobhunter/mobile/src/features/linkedin/LinkedInSearchRowsSkeleton.tsx": "The search rows' stand-in, rendered only inside LinkedInSearchesSkeleton's LoadingRegion and the whole-screen skeletons' LoadingRegions.",
  "apps/myjobhunter/mobile/src/features/linkedin/FindOnLinkedInScreenSkeleton.tsx": "The Find on LinkedIn section's stand-in, rendered only inside ApplicationDetailSkeleton's and CompanyDetailSkeleton's LoadingRegions.",
  "apps/myjobhunter/mobile/src/features/analyze/AnalysisSkeleton.tsx": "Hidden on purpose: rendered only by AnalyzeProgress, which announces what the AI is doing and labels its spinner.",
  "apps/myjobhunter/mobile/src/features/documents/DocumentSkeletonCard.tsx": "Card; rendered only inside DocumentsSkeleton's LoadingRegion.",
  "apps/myjobhunter/mobile/src/features/companies/CompanySkeletonRow.tsx": "Row; rendered only inside CompaniesSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/maps/LineupSkeletonRows.tsx": "Rows; rendered only inside LineupRowsSkeleton's and MapBoardSkeleton's LoadingRegions.",
  "apps/mygamingassistant/mobile/src/features/wow/shared/DirectionsLinkSkeleton.tsx": "Where a Directions link will be; rendered only inside the LoadingRegions of the page skeletons that hold a row with one.",
  "apps/mygamingassistant/mobile/src/features/wow/raidPrep/RaidQuestDetailSkeleton.tsx": "Bars where one attunement quest's details will be, one per quest; rendered only while RaidAttunement's single LoadingRegion announces the load.",
  "apps/mygamingassistant/mobile/src/features/shared/SkeletonLine.tsx": "One line of text; rendered only inside the LoadingRegions of GamesSkeleton, CharacterSheetSkeleton, GuildSkeleton and SelectedCharacterCard.",
  "apps/mygamingassistant/mobile/src/features/wow/auctionHouse/AuctionCount.tsx": "The count's stand-in shows only above AuctionListEmpty's loading outline, whose LoadingRegion announces the load.",
  "apps/mygamingassistant/mobile/src/features/wow/auctionHouse/AuctionRowSkeleton.tsx": "Row; rendered only inside AuctionListEmpty's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/professionTiers/PriceSlot.tsx": "A price's stand-in shows only while PriceStatusLine's LoadingRegion announces the load of the same prices.",
  "apps/mygamingassistant/mobile/src/features/wow/professionTiers/ProfessionCount.tsx": "The count's stand-in shows only above the list's loading outline, whose LoadingRegion announces the load.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/GuildBannerSkeleton.tsx": "The banner's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/GuildFirstsSkeleton.tsx": "The Firsts tab's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/GuildRosterSkeleton.tsx": "The Roster tab's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/help/GuildHelpSkeletonShape.tsx": "The Help tab's shape; rendered only inside GuildSkeleton's LoadingRegion and GuildHelpSkeleton's.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/help/GuildResistFightSkeletonShape.tsx": "The Resistance fights view's boss fight; rendered only inside GuildResistFightSkeleton's LoadingRegion and, through GuildHelpSkeletonShape, GuildSkeleton's and GuildHelpSkeleton's.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/GuildTitlesSkeleton.tsx": "The Titles tab's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/crafting/GuildCraftingSkeleton.tsx": "The Who can craft? tab's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/home/GuildHomeSkeleton.tsx": "The Home tab's shape; rendered only inside GuildSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/guild/home/GuildRowSkeleton.tsx": "One board row; rendered only inside GuildHomeSkeleton (GuildSkeleton's LoadingRegion) and GuildFactionSkeleton's own LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/food/FoodNameRowSkeleton.tsx": "Part of a card; rendered only inside FoodSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/writs/WritRowSkeleton.tsx": "Card; rendered only inside WritListEmpty's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/preBis/PreBisCardSkeleton.tsx": "One card of PreBisSkeleton's outline, rendered only inside its LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/preBis/PreBisSlotSkeleton.tsx": "One slot card of PreBisSkeleton's outline, rendered only inside its LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/goalPlanner/GoalPlanStripSkeleton.tsx": "The totals strip's stand-in shows only above the route's loading outline (GoalPlanSkeleton), whose LoadingRegion announces the load; hidden from accessibility itself.",
  "apps/mygamingassistant/mobile/src/features/wow/changes/ChangesCountSkeleton.tsx": "The count line's stand-in shows only above ChangesListSkeleton, whose LoadingRegion announces the load.",
  "apps/mygamingassistant/mobile/src/features/wow/hunterPets/AbilitiesSkeleton.tsx": "One list's shape; rendered only inside HunterPetsSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/hunterPets/BeastsSkeleton.tsx": "One list's shape; rendered only inside HunterPetsSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/hunterPets/PetIntroSkeleton.tsx": "Part of AbilitiesSkeleton and FamiliesSkeleton, both rendered only inside HunterPetsSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/wow/hunterPets/PetRowSkeleton.tsx": "Row; rendered only by AbilitiesSkeleton and FamiliesSkeleton, inside HunterPetsSkeleton's LoadingRegion.",
  "apps/mygamingassistant/mobile/src/features/packages/PackageLineupSkeletonRow.tsx": "Row; rendered only inside PackageDetailSkeleton's LoadingRegion and PackageLineupFetchedRow's busy wrapper labelled \"Loading lineup\".",
  "apps/myrecipes/mobile/src/features/versions/VersionHistoryScreen.tsx": "The compare bar's stand-in shows only while the list below shows VersionListSkeleton, whose LoadingRegion announces the load.",
  "apps/myrecipes/mobile/src/features/versions/DiffSkeletonRow.tsx": "Row; rendered only inside VersionDiffSkeleton's LoadingRegion.",
  "apps/myrecipes/mobile/src/features/recipes/RecipeTitleBlock.tsx": "The title's stand-in shows only above RecipeDetailSkeleton, whose LoadingRegion announces the load.",
};

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__" || entry.name === "node_modules") return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

/** True when some `<Skeleton>` (or a building block made of them) in the source sits outside every `<LoadingRegion>` element. */
export function hasUnannouncedSkeleton(source: string): boolean {
  return [...source.matchAll(/<(?:Skeleton|SkeletonOver|TextLineSkeleton|FactSkeleton)(?=[\s/>])/g)].some((match) => {
    const before = source.slice(0, match.index);
    const opened = before.match(/<LoadingRegion(?=[\s>])/g)?.length ?? 0;
    const closed = before.match(/<\/LoadingRegion>/g)?.length ?? 0;
    return opened <= closed;
  });
}

const files = SOURCE_ROOTS.flatMap(sourceFiles).map((path) => ({ path: path.replace(`${REPO_ROOT}/`, ""), source: readFileSync(path, "utf8") }));

describe("skeletons announce loading", () => {
  it("spots a Skeleton outside a LoadingRegion", () => {
    expect(hasUnannouncedSkeleton("<View><Skeleton height={20} /></View>")).toBe(true);
    expect(hasUnannouncedSkeleton("<LoadingRegion><Skeleton /></LoadingRegion>")).toBe(false);
    expect(hasUnannouncedSkeleton('<LoadingRegion label="x"><View><Skeleton /></View></LoadingRegion>')).toBe(false);
    expect(hasUnannouncedSkeleton("<LoadingRegion><Skeleton /></LoadingRegion>{busy ? <Skeleton /> : null}")).toBe(true);
    expect(hasUnannouncedSkeleton("import { Skeleton } from 'x'; <SkeletonRow />")).toBe(false);
    expect(hasUnannouncedSkeleton("<View><TextLineSkeleton fontSize={16} /></View>")).toBe(true);
    expect(hasUnannouncedSkeleton("<View><FactSkeleton /></View>")).toBe(true);
    expect(hasUnannouncedSkeleton("<View><SkeletonOver><Text /></SkeletonOver></View>")).toBe(true);
    expect(hasUnannouncedSkeleton("<LoadingRegion><FactSkeleton /><TextLineSkeleton fontSize={16} /></LoadingRegion>")).toBe(false);
  });

  it("finds the source files to scan", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("is true of every Skeleton in the apps and shared-mobile: it sits in a LoadingRegion, or its file says what announces it instead", () => {
    const offenders = files.filter(({ path, source }) => hasUnannouncedSkeleton(source) && !(path in ANNOUNCED_ELSEWHERE)).map(({ path }) => path);

    expect(offenders).toEqual([]);
  });

  it("keeps no stale allowlist entries", () => {
    const stillNeeded = new Set(files.filter(({ source }) => hasUnannouncedSkeleton(source)).map(({ path }) => path));

    expect(Object.keys(ANNOUNCED_ELSEWHERE).filter((path) => !stillNeeded.has(path))).toEqual([]);
  });
});
