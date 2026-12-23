
import { useEffect, useMemo, useState } from "react";
import {
  FiPlus,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiUsers,
  FiEye,
  FiEdit2,
  FiAlertTriangle,
} from "react-icons/fi";
import {
  hasPermission,
  PERMISSIONS,
} from "../utils/permissions";
import { getAnimals } from "../services/herd.service";
import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";
import AddAnimalModal from "../components/herd/AddAnimalModal";
import AnimalDetailsModal from "../components/herd/AnimalDetailsModal";
import EditAnimalModal from "../components/herd/EditAnimalModal";
import MarkDeceasedModal from "../components/herd/MarkDeceasedModal";
import { useAuth } from "../context/AuthContext";

export default function HerdPage() {
  const { user, logout } = useAuth();

  const [animals, setAnimals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("ALL");
  const [sexFilter, setSexFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedAnimalId, setSelectedAnimalId] = useState(null);
  const [selectedAnimalToEdit, setSelectedAnimalToEdit] = useState(null);
  const [selectedAnimalToDecease, setSelectedAnimalToDecease] = useState(null);

  const canAddAnimals = hasPermission(
  user,
  PERMISSIONS.CREATE_ANIMAL
);

const canEditAnimals = hasPermission(
  user,
  PERMISSIONS.UPDATE_ANIMAL
);

  const loadAnimals = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getAnimals();
      setAnimals(data);
    } catch (err) {
      console.error("Failed to load animals:", err);
      setError(
        err.response?.data?.message || "Unable to load livestock records."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnimals();
  }, []);

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  const handleAnimalAdded = (newAnimal) => {
    setAnimals((previous) =>
      previous.some((animal) => animal.animal_id === newAnimal.animal_id)
        ? previous.map((animal) =>
            animal.animal_id === newAnimal.animal_id ? newAnimal : animal,
          )
        : [newAnimal, ...previous],
    );
  };

  const handleAnimalUpdated = (updatedAnimal) => {
    setAnimals((previous) =>
      previous.map((animal) =>
        animal.animal_id === updatedAnimal.animal_id
          ? updatedAnimal
          : animal
      )
    );
  };

  const speciesOptions = useMemo(
    () => [...new Set(animals.map((animal) => animal.species).filter(Boolean))],
    [animals]
  );

  const filteredAnimals = useMemo(() => {
    return animals.filter((animal) => {
      const searchText = search.trim().toLowerCase();

      const matchesSearch =
        !searchText ||
        animal.name?.toLowerCase().includes(searchText) ||
        animal.tag_number?.toLowerCase().includes(searchText) ||
        animal.breed?.toLowerCase().includes(searchText);

      const matchesSpecies =
        speciesFilter === "ALL" || animal.species === speciesFilter;

      const matchesSex = sexFilter === "ALL" || animal.sex === sexFilter;

      const matchesStatus =
        statusFilter === "ALL" || animal.status === statusFilter;

      return matchesSearch && matchesSpecies && matchesSex && matchesStatus;
    });
  }, [animals, search, speciesFilter, sexFilter, statusFilter]);

  const activeCount = animals.filter(
    (animal) => animal.status === "ACTIVE"
  ).length;

  const femaleCount = animals.filter(
    (animal) => animal.sex === "FEMALE"
  ).length;

  const maleCount = animals.filter(
    (animal) => animal.sex === "MALE"
  ).length;

  return (
    <div className="dashboard-layout">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
        />

        <div className="dashboard-content herd-content">
          <section className="herd-page-heading">
            <div>
              <span className="welcome-label">LIVESTOCK MANAGEMENT</span>
              <h2>Herd Directory</h2>
              <p>Manage and monitor all animals registered on your farm.</p>
            </div>

            {canAddAnimals && (
  <button
    type="button"
    className="herd-add-button"
    onClick={() => setShowAddModal(true)}
  >
    <FiPlus />
    Add Animal
  </button>
)}
          </section>

          <section className="herd-summary-grid">
            <article className="herd-summary-card">
              <div className="herd-summary-icon green">
                <FiUsers />
              </div>
              <div>
                <span>Total Livestock</span>
                <strong>{animals.length}</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon blue">
                <FiUsers />
              </div>
              <div>
                <span>Active Animals</span>
                <strong>{activeCount}</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon purple">
                <FiUsers />
              </div>
              <div>
                <span>Female Animals</span>
                <strong>{femaleCount}</strong>
              </div>
            </article>

            <article className="herd-summary-card">
              <div className="herd-summary-icon orange">
                <FiUsers />
              </div>
              <div>
                <span>Male Animals</span>
                <strong>{maleCount}</strong>
              </div>
            </article>
          </section>

          <section className="herd-directory-panel">
            <div className="herd-directory-header">
              <div>
                <h3>All Animals</h3>
                <p>
                  Showing {filteredAnimals.length} of {animals.length} animals
                </p>
              </div>

              <button
                type="button"
                className="herd-refresh-button"
                onClick={loadAnimals}
                disabled={loading}
              >
                <FiRefreshCw className={loading ? "refresh-spinning" : ""} />
                Refresh
              </button>
            </div>

            <div className="herd-toolbar">
              <div className="herd-search">
                <FiSearch />
                <input
                  type="search"
                  placeholder="Search by animal name, tag or breed..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div className="herd-filters">
                <FiFilter />

                <select
                  value={speciesFilter}
                  onChange={(event) => setSpeciesFilter(event.target.value)}
                >
                  <option value="ALL">All Species</option>
                  {speciesOptions.map((species) => (
                    <option key={species} value={species}>
                      {species}
                    </option>
                  ))}
                </select>

                <select
                  value={sexFilter}
                  onChange={(event) => setSexFilter(event.target.value)}
                >
                  <option value="ALL">All Sexes</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="DECEASED">Deceased</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="dashboard-state">
                <div className="dashboard-loader" />
                <p>Loading livestock records...</p>
              </div>
            ) : error ? (
              <div className="dashboard-error">
                <p>{error}</p>
                <button onClick={loadAnimals}>Try Again</button>
              </div>
            ) : filteredAnimals.length === 0 ? (
              <div className="herd-empty-state">
                <FiUsers size={35} />
                <h3>No animals found</h3>
                <p>
                  {animals.length === 0
                    ? "Your farm has no livestock records yet."
                    : "Try changing your search or filters."}
                </p>
              </div>
            ) : (
              <div className="herd-table-wrapper">
                <table className="herd-table">
                  <thead>
                    <tr>
                      <th>Animal</th>
                      <th>Tag Number</th>
                      <th>Species</th>
                      <th>Breed</th>
                      <th>Sex</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredAnimals.map((animal) => (
                      <tr key={animal.animal_id}>
                        <td>
                          <div className="herd-animal-name">
                            <div className={`herd-animal-avatar ${animal.image_url ? "has-photo" : ""}`}>
                              {animal.image_url ? (
                                <img src={animal.image_url} alt="" loading="lazy" />
                              ) : (
                                (animal.name || animal.tag_number || "A")
                                  .charAt(0)
                                  .toUpperCase()
                              )}
                            </div>
                            <strong>{animal.name || "Unnamed Animal"}</strong>
                          </div>
                        </td>

                        <td>{animal.tag_number}</td>
                        <td>{animal.species}</td>
                        <td>{animal.breed || "—"}</td>
                        <td>
                          {animal.sex
                            ? animal.sex.charAt(0) +
                              animal.sex.slice(1).toLowerCase()
                            : "Unknown"}
                        </td>
                        <td>
                          <span
                            className={`herd-status ${
                              animal.status === "ACTIVE"
                                ? "active"
                                : animal.status === "DECEASED"
                                  ? "deceased"
                                  : "inactive"
                            }`}
                          >
                            {animal.status || "Unknown"}
                          </span>
                        </td>

                        <td>
                          <div className="herd-action-buttons">
                            <button
                              type="button"
                              className="herd-view-button"
                              title="View animal"
                              onClick={() =>
                                setSelectedAnimalId(animal.animal_id)
                              }
                            >
                              <FiEye />
                              View
                            </button>

                            {canEditAnimals && (
                              <>
                                <button
                                  type="button"
                                  className="herd-edit-button"
                                  title="Edit animal"
                                  onClick={() =>
                                    setSelectedAnimalToEdit(animal)
                                  }
                                >
                                  <FiEdit2 />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="herd-deceased-button"
                                  title={animal.status === "DECEASED"
                                    ? "Edit death record"
                                    : "Mark animal as deceased"}
                                  onClick={() =>
                                    setSelectedAnimalToDecease(animal)
                                  }
                                >
                                  <FiAlertTriangle />
                                  {animal.status === "DECEASED"
                                    ? "Death Record"
                                    : "Mark Deceased"}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {showAddModal && (
          <AddAnimalModal
            onClose={() => setShowAddModal(false)}
            onAnimalAdded={handleAnimalAdded}
          />
        )}

        {selectedAnimalId && (
          <AnimalDetailsModal
            animalId={selectedAnimalId}
            onClose={() => setSelectedAnimalId(null)}
          />
        )}

        {canEditAnimals && selectedAnimalToEdit && (
          <EditAnimalModal
            animal={selectedAnimalToEdit}
            onClose={() => setSelectedAnimalToEdit(null)}
            onAnimalUpdated={handleAnimalUpdated}
          />
        )}

        {canEditAnimals && selectedAnimalToDecease && (
          <MarkDeceasedModal
            animal={selectedAnimalToDecease}
            onClose={() => setSelectedAnimalToDecease(null)}
            onAnimalUpdated={handleAnimalUpdated}
          />
        )}

        <MobileNavigation />
      </main>
    </div>
  );
}
