import HistoryList from "@/features/history/HistoryList";

/** /history -- past conversations, newest first. */
export default function History() {
  return (
    <div className="p-4 sm:p-6 max-w-2xl">
      <HistoryList />
    </div>
  );
}
