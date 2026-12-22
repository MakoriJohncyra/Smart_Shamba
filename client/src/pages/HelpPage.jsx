import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiBookOpen,
  FiHelpCircle,
  FiMail,
  FiSearch,
  FiSend,
} from "react-icons/fi";

import { useAuth } from "../context/AuthContext";
import { sendSupportRequest } from "../services/support.service";

import Sidebar from "../components/dashboard/Sidebar";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import MobileNavigation from "../components/dashboard/MobileNavigation";

const GUIDES = [
  {
    title: "Getting started",
    description:
      "Create your account, set up your farm, and open your dashboard.",
    steps: [
      "Register using the Farm Owner registration page.",
      "Enter your farm name, location, and contact information.",
      "Sign in and review the farm overview on your dashboard.",
    ],
  },
  {
    title: "Managing livestock",
    description:
      "Maintain accurate animal records and operational history.",
    steps: [
      "Open Herd Management to view registered animals.",
      "Owners and Managers can add or edit animal records.",
      "Use search and filters to locate animals quickly.",
    ],
  },
  {
    title: "Inviting staff",
    description:
      "Give Managers, Workers, and Veterinary Officers secure access.",
    steps: [
      "Open Staff & Roles as a Farm Owner.",
      "Select Invite Staff and enter the recipient's details.",
      "The recipient accepts the emailed invitation and creates a password.",
    ],
  },
  {
    title: "Reports and analytics",
    description:
      "Review farm performance and export operational information.",
    steps: [
      "Open Reports & Analytics.",
      "Select a report and apply an optional date range.",
      "Export the current report as PDF or Excel.",
    ],
  },
  {
    title: "Password recovery",
    description:
      "Recover access without contacting an administrator.",
    steps: [
      "Open Forgot Password on the sign-in page.",
      "Enter your registered email and check your inbox.",
      "Use the reset link within 30 minutes and only once.",
    ],
  },
  {
    title: "Understanding access errors",
    description:
      "A 403 response means your current role cannot perform an action.",
    steps: [
      "Review the permission associated with your role.",
      "Contact the Farm Owner if your role needs to change.",
      "Sign in again after a role change because existing sessions are invalidated.",
    ],
  },
];

const FAQS = [
  {
    question: "Why can I not see Staff & Roles?",
    answer:
      "Staff & Roles is available to Farm Owners and Administrators. Workers, Managers, and Veterinary Officers do not receive staff-administration permission.",
  },
  {
    question: "Why is my reset link not working?",
    answer:
      "Password reset links expire after 30 minutes and become invalid immediately after use. Request a new link from the Forgot Password page.",
  },
  {
    question: "Why did I receive a 403 page?",
    answer:
      "Your authenticated account does not have permission for the requested resource. Contact your Farm Owner to review your assigned role.",
  },
  {
    question: "Why is my report empty?",
    answer:
      "The selected date range may contain no records. Clear the filters or choose a wider range. Farm Overview does not exclude older farms based on their creation date.",
  },
  {
    question: "What happens when a staff account is deactivated?",
    answer:
      "The account can no longer sign in, and its existing JWT sessions are invalidated through token-version changes. Historical farm records are preserved.",
  },
  {
    question: "Can I change my own password?",
    answer:
      "Yes. Authenticated users can use the account password-change workflow. If you cannot sign in, use Forgot Password instead.",
  },
];

const INITIAL_FORM = {
  category: "TECHNICAL_ISSUE",
  subject: "",
  message: "",
};

export default function HelpPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const normalizedSearch = search.trim().toLowerCase();

  const filteredGuides = GUIDES.filter((guide) =>
    [
      guide.title,
      guide.description,
      ...guide.steps,
    ].some((text) =>
      text.toLowerCase().includes(normalizedSearch),
    ),
  );

  const filteredFaqs = FAQS.filter((faq) =>
    `${faq.question} ${faq.answer}`
      .toLowerCase()
      .includes(normalizedSearch),
  );

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setError("");
    setMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await sendSupportRequest(form);
      setMessage(response.message);
      setForm(INITIAL_FORM);
    } catch (err) {
      const data = err.response?.data;

      setError(
        data?.errors?.[0]?.message ||
          data?.message ||
          "Unable to send your support request. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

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
          title="Help & Support"
          subtitle="Find guidance or contact the Smart Shamba support team."
        />

        <div className="dashboard-content help-content">
          <section className="herd-page-heading">
            <div>
              <span className="welcome-label">HELP CENTRE</span>
              <h2>How can we help?</h2>
              <p>
                Search guides and frequently asked questions, or send a
                support request.
              </p>
            </div>
          </section>

          <div className="help-search">
            <FiSearch size={20} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search guides, permissions, password recovery..."
              aria-label="Search help content"
            />
          </div>

          <section className="help-section">
            <div className="help-section-heading">
              <FiBookOpen size={22} />
              <div>
                <h3>User guides</h3>
                <p>Step-by-step help for common Smart Shamba tasks.</p>
              </div>
            </div>

            {filteredGuides.length === 0 ? (
              <div className="dashboard-empty">
                No guides match your search.
              </div>
            ) : (
              <div className="help-guide-grid">
                {filteredGuides.map((guide) => (
                  <article
                    className="help-guide"
                    key={guide.title}
                  >
                    <h4>{guide.title}</h4>
                    <p>{guide.description}</p>
                    <ol>
                      {guide.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="help-section">
            <div className="help-section-heading">
              <FiHelpCircle size={22} />
              <div>
                <h3>Frequently asked questions</h3>
                <p>Answers to common account and farm-management issues.</p>
              </div>
            </div>

            <div className="help-faq-list">
              {filteredFaqs.map((faq) => (
                <details key={faq.question} className="help-faq">
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}

              {filteredFaqs.length === 0 && (
                <div className="dashboard-empty">
                  No frequently asked questions match your search.
                </div>
              )}
            </div>
          </section>

          <section className="help-section help-support-section">
            <div className="help-section-heading">
              <FiMail size={22} />
              <div>
                <h3>Contact support</h3>
                <p>
                  Requests are sent from {user?.email} to the Smart Shamba
                  support inbox.
                </p>
              </div>
            </div>

            <form
              className="help-support-form"
              onSubmit={handleSubmit}
              aria-busy={loading}
            >
              <label>
                Category
                <select
                  name="category"
                  value={form.category}
                  onChange={updateForm}
                  required
                >
                  <option value="ACCOUNT_ACCESS">Account Access</option>
                  <option value="STAFF_MANAGEMENT">
                    Staff Management
                  </option>
                  <option value="FARM_OPERATIONS">
                    Farm Operations
                  </option>
                  <option value="REPORTS">Reports & Analytics</option>
                  <option value="TECHNICAL_ISSUE">
                    Technical Issue
                  </option>
                  <option value="OTHER">Other</option>
                </select>
              </label>

              <label>
                Subject
                <input
                  name="subject"
                  value={form.subject}
                  onChange={updateForm}
                  minLength={3}
                  maxLength={150}
                  placeholder="Briefly describe the issue"
                  required
                />
              </label>

              <label>
                Message
                <textarea
                  name="message"
                  value={form.message}
                  onChange={updateForm}
                  minLength={10}
                  maxLength={5000}
                  rows={7}
                  placeholder="Explain what happened, what you expected, and any error message you received."
                  required
                />
              </label>

              {error && (
                <div className="auth-alert error-alert" role="alert">
                  {error}
                </div>
              )}

              {message && (
                <div
                  className="auth-alert success-alert"
                  role="status"
                >
                  {message}
                </div>
              )}

              <button
                type="submit"
                className="herd-add-button"
                disabled={loading}
              >
                <FiSend />
                {loading ? "Sending Request..." : "Send Support Request"}
              </button>
            </form>
          </section>
        </div>

        <MobileNavigation />
      </main>
    </div>
  );
}