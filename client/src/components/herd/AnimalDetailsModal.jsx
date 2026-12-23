import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FiActivity,
  FiAlertCircle,
  FiCalendar,
  FiDroplet,
  FiHeart,
  FiPackage,
  FiRefreshCw,
  FiShield,
  FiShoppingBag,
  FiTrendingUp,
  FiUsers,
  FiX,
} from "react-icons/fi";
import { getAnimalHistory } from "../../services/herd.service";
import {
  formatDate,
  formatMoney,
  formatNumber,
} from "../../utils/animalCare";

const EMPTY_HISTORY = {
  milk: [],
  feeding: [],
  breeding: [],
  health: [],
  vaccinations: [],
  growth: [],
  sales: [],
  offspring: [],
};

const HISTORY_TABS = [
  { id: "overview", label: "Overview", icon: FiUsers },
  { id: "health", label: "Health", icon: FiActivity, count: "health" },
  { id: "vaccinations", label: "Vaccines", icon: FiShield, count: "vaccinations" },
  { id: "growth", label: "Growth", icon: FiTrendingUp, count: "growth" },
  { id: "milk", label: "Milk", icon: FiDroplet, count: "milk" },
  { id: "feeding", label: "Feed", icon: FiPackage, count: "feeding" },
  { id: "breeding", label: "Breeding", icon: FiHeart, count: "breeding" },
  { id: "sales", label: "Sales", icon: FiShoppingBag, count: "sales" },
  { id: "offspring", label: "Offspring", icon: FiUsers, count: "offspring" },
];

function DetailItem({ label, value }) {
  return (
    <div className="animal-detail-item">
      <span>{label}</span>
      <strong>{value ?? "Not provided"}</strong>
    </div>
  );
}

function HistoryEntries({ records, emptyMessage, children }) {
  if (!records.length) {
    return <div className="history-empty"><FiCalendar /><p>{emptyMessage}</p></div>;
  }
  return <div className="history-entry-list">{records.map(children)}</div>;
}

function HistoryEntry({ date, title, subtitle, children }) {
  return (
    <article className="history-entry">
      <div className="history-entry-date">{formatDate(date)}</div>
      <div className="history-entry-body">
        <h4>{title}</h4>
        {subtitle && <p>{subtitle}</p>}
        {children && <dl>{children}</dl>}
      </div>
    </article>
  );
}

function HistoryValue({ label, value }) {
  return <div><dt>{label}</dt><dd>{value || "Not recorded"}</dd></div>;
}

export default function AnimalDetailsModal({ animalId, onClose }) {
  const [animal, setAnimal] = useState(null);
  const [history, setHistory] = useState(EMPTY_HISTORY);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnimal = async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getAnimalHistory(animalId);
      setAnimal(data.animal);
      setHistory({ ...EMPTY_HISTORY, ...data.history });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load the animal profile and history. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveTab("overview");
    loadAnimal();
  }, [animalId]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const totalRecords = Object.values(history).reduce(
    (sum, records) => sum + records.length,
    0,
  );

  return (
    <div
      className="herd-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="herd-modal animal-details-modal animal-history-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="animal-history-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">COMPLETE ANIMAL RECORD</span>
            <h2 id="animal-history-title">Animal Profile & History</h2>
            <p>Identity, parentage and linked farm records in one place.</p>
          </div>
          <button type="button" className="herd-modal-close" onClick={onClose} aria-label="Close animal history">
            <FiX />
          </button>
        </div>

        {loading ? (
          <div className="animal-details-state" role="status">
            <FiRefreshCw className="animal-details-spinner" />
            <p>Loading the complete animal history...</p>
          </div>
        ) : error ? (
          <div className="animal-details-state animal-details-error" role="alert">
            <FiAlertCircle size={24} /><p>{error}</p>
            <button type="button" className="herd-submit-button" onClick={loadAnimal}>Try Again</button>
          </div>
        ) : animal ? (
          <>
            <div className="animal-details-profile">
              <div className={`animal-details-avatar ${animal.image_url ? "has-photo" : ""}`}>
                {animal.image_url ? (
                  <img
                    src={animal.image_url}
                    alt={`${animal.name || animal.tag_number || "Animal"} profile`}
                  />
                ) : (
                  (animal.name || animal.tag_number || "A").charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <h3>{animal.name || "Unnamed Animal"}</h3>
                <p>Tag: {animal.tag_number} · {totalRecords} linked records</p>
                <span className={`animal-details-status ${animal.status === "ACTIVE" ? "active" : animal.status === "DECEASED" ? "deceased" : "inactive"}`}>{animal.status || "UNKNOWN"}</span>
              </div>
            </div>

            <div className="history-tabs" role="tablist" aria-label="Animal history sections">
              {HISTORY_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    className={activeTab === tab.id ? "active" : ""}
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon /> {tab.label}
                    {tab.count && <span>{history[tab.count].length}</span>}
                  </button>
                );
              })}
            </div>

            <div className="history-tab-content" role="tabpanel">
              {activeTab === "overview" && (
                <>
                  {animal.status === "DECEASED" && (
                    <div className="animal-details-section deceased-details-section">
                      <h3>Death record</h3>
                      <div className="animal-details-grid">
                        <DetailItem label="Date of Death" value={formatDate(animal.death_date)} />
                        <DetailItem label="Cause of Death" value={animal.cause_of_death} />
                        <DetailItem label="Additional Notes" value={animal.death_notes} />
                      </div>
                    </div>
                  )}
                  <div className="animal-details-section">
                    <h3>Identification & parentage</h3>
                    <div className="animal-details-grid">
                      <DetailItem label="Tag Number" value={animal.tag_number} />
                      <DetailItem label="Animal Name" value={animal.name} />
                      <DetailItem label="Species" value={animal.species} />
                      <DetailItem label="Breed" value={animal.breed} />
                      <DetailItem label="Sex" value={animal.sex} />
                      <DetailItem label="Date of Birth" value={formatDate(animal.date_of_birth)} />
                      <DetailItem label="Dam" value={animal.dam_tag_number ? `${animal.dam_tag_number}${animal.dam_name ? ` · ${animal.dam_name}` : ""}` : null} />
                      <DetailItem label="Sire" value={animal.sire_tag_number ? `${animal.sire_tag_number}${animal.sire_name ? ` · ${animal.sire_name}` : ""}` : null} />
                      <DetailItem label="Registration Date" value={formatDate(animal.created_at)} />
                      <DetailItem label="Farm ID" value={animal.farm_id} />
                    </div>
                  </div>
                  {animal.calf_id && (
                    <div className="animal-details-section">
                      <h3>Calf lifecycle</h3>
                      <div className="animal-details-grid">
                        <DetailItem label="Birth Weight" value={animal.birth_weight_kg ? formatNumber(animal.birth_weight_kg, " kg") : null} />
                        <DetailItem label="Weaning Date" value={formatDate(animal.weaning_date)} />
                        <DetailItem label="Weaning Weight" value={animal.weaning_weight_kg ? formatNumber(animal.weaning_weight_kg, " kg") : null} />
                        <DetailItem label="Main Herd Entry" value={formatDate(animal.herd_entry_date)} />
                      </div>
                    </div>
                  )}
                  <div className="history-overview-actions">
                    <Link to="/health" className="herd-submit-button"><FiActivity /> Manage health</Link>
                    <Link to="/growth" className="herd-cancel-button"><FiTrendingUp /> Manage growth</Link>
                  </div>
                </>
              )}

              {activeTab === "health" && (
                <HistoryEntries records={history.health} emptyMessage="No health visits have been recorded for this animal.">
                  {(record) => (
                    <HistoryEntry key={record.health_record_id} date={record.visit_date} title={record.diagnosis || "Health visit"} subtitle={record.treatment || "No treatment recorded"}>
                      <HistoryValue label="Symptoms" value={record.symptoms} />
                      <HistoryValue label="Follow-up" value={formatDate(record.follow_up_date)} />
                      <HistoryValue label="Attended by" value={record.attended_by_name} />
                      <HistoryValue label="Notes" value={record.notes} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "vaccinations" && (
                <HistoryEntries records={history.vaccinations} emptyMessage="No vaccinations have been recorded for this animal.">
                  {(record) => (
                    <HistoryEntry key={record.vaccination_record_id} date={record.vaccination_date} title={record.vaccine_name} subtitle={record.batch_number ? `Batch ${record.batch_number}` : "No batch number recorded"}>
                      <HistoryValue label="Next due" value={formatDate(record.next_due_date)} />
                      <HistoryValue label="Administered by" value={record.administered_by_name} />
                      <HistoryValue label="Notes" value={record.notes} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "growth" && (
                <HistoryEntries records={history.growth} emptyMessage="No growth measurements have been recorded for this animal.">
                  {(record) => (
                    <HistoryEntry key={record.growth_record_id} date={record.measured_on} title={record.weight_kg ? formatNumber(record.weight_kg, " kg") : "Measurement"} subtitle={record.notes}>
                      <HistoryValue label="Weight" value={record.weight_kg ? formatNumber(record.weight_kg, " kg") : null} />
                      <HistoryValue label="Height" value={record.height_cm ? formatNumber(record.height_cm, " cm") : null} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "milk" && (
                <HistoryEntries records={history.milk} emptyMessage="No milk production has been recorded for this animal.">
                  {(record) => (
                    <HistoryEntry key={record.milk_record_id} date={record.record_date} title={formatNumber(record.quantity_litres, " L")} subtitle={record.session ? `${record.session} session` : "Session not recorded"}>
                      <HistoryValue label="Recorded by" value={record.recorded_by_name} />
                      <HistoryValue label="Notes" value={record.notes} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "feeding" && (
                <HistoryEntries records={history.feeding} emptyMessage="No animal-specific feed records are linked to this animal.">
                  {(record) => (
                    <HistoryEntry key={record.feed_record_id} date={record.recorded_at} title={record.feed_type} subtitle={`${formatNumber(record.quantity)} ${record.unit}`}>
                      <HistoryValue label="Cost" value={record.cost === null ? null : formatMoney(record.cost)} />
                      <HistoryValue label="Recorded by" value={record.recorded_by_name} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "breeding" && (
                <HistoryEntries records={history.breeding} emptyMessage="No breeding events have been recorded for this animal.">
                  {(record) => (
                    <HistoryEntry key={record.breeding_event_id} date={record.event_date} title={String(record.event_type || "Breeding event").replaceAll("_", " ")} subtitle={record.outcome}>
                      <HistoryValue label="Sire reference" value={record.sire_reference} />
                      <HistoryValue label="Expected due date" value={formatDate(record.expected_due_date)} />
                      <HistoryValue label="Recorded by" value={record.recorded_by_name} />
                      <HistoryValue label="Notes" value={record.notes} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "sales" && (
                <HistoryEntries records={history.sales} emptyMessage="No sales are linked to this animal.">
                  {(record) => (
                    <HistoryEntry key={record.sale_id} date={record.sale_date} title={record.product_description} subtitle={formatMoney(record.total_amount)}>
                      <HistoryValue label="Buyer" value={record.buyer_name} />
                      <HistoryValue label="Quantity" value={`${formatNumber(record.quantity)} ${record.unit}`} />
                      <HistoryValue label="Unit price" value={formatMoney(record.unit_price)} />
                      <HistoryValue label="Recorded by" value={record.recorded_by_name} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}

              {activeTab === "offspring" && (
                <HistoryEntries records={history.offspring} emptyMessage="No registered offspring are linked to this animal.">
                  {(record) => (
                    <HistoryEntry key={record.calf_id} date={record.birth_date} title={record.calf_name || record.calf_tag_number || `Calf ${record.calf_id}`} subtitle={[record.calf_breed, record.calf_sex].filter(Boolean).join(" · ") || "Calf record"}>
                      <HistoryValue label="Tag" value={record.calf_tag_number} />
                      <HistoryValue label="Birth weight" value={record.birth_weight_kg ? formatNumber(record.birth_weight_kg, " kg") : null} />
                      <HistoryValue label="Weaning" value={formatDate(record.weaning_date)} />
                      <HistoryValue label="Herd entry" value={formatDate(record.herd_entry_date)} />
                    </HistoryEntry>
                  )}
                </HistoryEntries>
              )}
            </div>
          </>
        ) : null}

        <div className="herd-modal-actions">
          <button type="button" className="herd-cancel-button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
