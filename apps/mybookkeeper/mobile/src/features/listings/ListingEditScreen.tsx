import ListingFormScreen from "./ListingFormScreen";
import ListingFormSkeleton from "./ListingFormSkeleton";
import ListingGate from "./ListingGate";

export default function ListingEditScreen({ id }: { id: string }) {
  return <ListingGate id={id} requireWrite skeleton={<ListingFormSkeleton />}>{(listing) => <ListingFormScreen key={listing.id} original={listing} />}</ListingGate>;
}
