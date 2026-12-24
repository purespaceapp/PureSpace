import { isActiveCleaner } from "@/lib/employee-status";

type EmployeeCardProps = {
  id: number;
  name: string;
  phone: string;
  email: string;
  status: string;
  onView: () => void;
  onEdit: () => void;
  onArchive?: () => void;
};
export default function EmployeeCard({
  id,
  name,
  phone,
  email,
  status,
  onView,
  onEdit,
  onArchive,
}: EmployeeCardProps) {
  return (
    <div className="bg-white rounded-2xl shadow-md p-6 border">

      <div className="flex justify-between items-start">

        <div>
          <h2 className="text-2xl font-bold">
            {name}
          </h2>

          <p className="text-gray-500 mt-1">
            📧 {email}
          </p>
        </div>

        <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
          {isActiveCleaner({ status }) ? "Active" : "Archived"}
        </span>

      </div>

      <div className="mt-6">

        <p>
          <strong>Phone:</strong> {phone}
        </p>

      </div>

      <div className="flex gap-3 mt-6">

        <button
          onClick={onView}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg"
        >
          View
        </button>

        <button
  onClick={onEdit}
  className="bg-gray-200 hover:bg-gray-300 px-4 py-2 rounded-lg transition"
>
  Edit
</button>
        {isActiveCleaner({ status }) && onArchive && (
          <button
            onClick={onArchive}
            className="bg-amber-100 text-amber-800 hover:bg-amber-200 px-4 py-2 rounded-lg transition"
          >
            Archive
          </button>
        )}

      </div>

    </div>
  );
}