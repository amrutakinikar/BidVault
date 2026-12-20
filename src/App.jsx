
import { useState, useEffect } from "react";
import {
  Gavel, Search, Bell, User, LayoutDashboard, Grid2X2,
  Heart, Clock, TrendingUp, Menu, ChevronRight,
  SlidersHorizontal, ArrowUpRight, ShieldCheck
} from "lucide-react";
import "./App.css";

const categories = [
  "All Items",
  "Electronics",
  "Mobiles",
  "Vehicles",
  "Furniture",
  "Collectibles"
];

function App() {
  const [active, setActive] = useState("All Items");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [bid, setBid] = useState("");
  const [message, setMessage] = useState("");
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState("");

  const [stats, setStats] = useState({
    activeAuctions: 0,
    activeBids: 0,
    successfulWins: 0,
    marketplaceValue: 0
  });

  const [bidHistory, setBidHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Load auctions from Oracle database
  const loadAuctions = async () => {
    try {
      const response = await fetch(
        "http://localhost:5000/api/auctions"
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || "Could not load auctions");
      }

      const images = {
        1: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=700",
        2: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=700",
        3: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=700",
        4: "https://images.unsplash.com/photo-1592078615290-033ee584e267?w=700",
        5: "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=700"
      };

      const records = data.auctions.map(row => {
        const endDate = row[9] ? new Date(row[9]) : null;
        const remaining = endDate ? endDate - Date.now() : 0;

        let time = "Ended";

        if (remaining > 0) {
          const hours = Math.floor(remaining / 3600000);
          const days = Math.floor(hours / 24);

          time = days > 0
            ? `${days}d ${hours % 24}h`
            : `${hours}h ${Math.floor(
                (remaining % 3600000) / 60000
              )}m`;
        }

        return {
          id: row[0],
          name: row[1],
          description: row[2],
          condition: row[3],
          start: row[6],
          price: row[7] ?? row[6],
          category: row[5],
          startTime: row[8],
          endTime: row[9],
          status: row[10],
          seller: row[11],
          bids: row[12],
          image: images[row[0]],
          time
        };
      });

      setAuctions(records);
      setDbError("");

    } catch (error) {
      setDbError(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Load dashboard statistics
  const loadDashboardStats = async () => {
    try {
      const response = await fetch(
        "http://localhost:5000/api/dashboard-stats"
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error("Could not load dashboard statistics");
      }

      setStats(data.stats);

    } catch (error) {
      console.error("Dashboard statistics error:", error);
    }
  };

  // Load bid history
  const loadBidHistory = async (auctionId) => {
    try {
      setHistoryLoading(true);

      const response = await fetch(
        `http://localhost:5000/api/auctions/${auctionId}/bids`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Could not load bid history"
        );
      }

      setBidHistory(data.bids || []);

    } catch (error) {
      console.error("Bid history error:", error);
      setBidHistory([]);

    } finally {
      setHistoryLoading(false);
    }
  };

  // Initial loading
  useEffect(() => {
    loadAuctions();
    loadDashboardStats();
  }, []);

  // Search and category filtering
  const filtered = auctions.filter(item =>
    (active === "All Items" || item.category === active) &&
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  // Open auction details
  const openAuction = (item) => {
    setSelected(item);
    setBid("");
    setMessage("");
    setBidHistory([]);
    loadBidHistory(item.id);
  };

  // Place bid using Oracle stored procedure
  async function placeBid() {
    if (!bid || Number(bid) <= selected.price) {
      setMessage("Enter an amount higher than the current bid.");
      return;
    }

    if (selected.status !== "ACTIVE") {
      setMessage("This auction is not active.");
      return;
    }

    try {
      setMessage("Submitting your bid...");

      const response = await fetch(
        "http://localhost:5000/api/bids",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            auctionId: selected.id,
            bidderId: 5,
            bidAmount: Number(bid)
          })
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Bid could not be placed."
        );
      }

      setMessage("Bid placed successfully!");

      await loadAuctions();
      await loadDashboardStats();
      await loadBidHistory(selected.id);

      const updated = await fetch(
        "http://localhost:5000/api/auctions"
      );

      const latest = await updated.json();

      const row = latest.auctions.find(
        item => item[0] === selected.id
      );

      if (row) {
        setSelected(previous => ({
          ...previous,
          price: row[7] ?? row[6],
          bids: row[12]
        }));
      }

      setBid("");

    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <div className="app-shell">

      {/* Sidebar */}
      <aside className="sidebar">

        <div className="brand">
          <span className="brand-icon">
            <Gavel size={23} />
          </span>
          <span>
            BID<span className="gold">VAULT</span>
          </span>
        </div>

        <div className="side-label">MENU</div>

        <button className="side-link active">
          <LayoutDashboard size={19} /> Overview
        </button>

        <button
          className="side-link"
          onClick={() =>
            document.getElementById("auction-grid")
              .scrollIntoView({ behavior: "smooth" })
          }
        >
          <Grid2X2 size={19} /> Explore Auctions
        </button>

        <button className="side-link">
          <Gavel size={19} /> My Bids
        </button>

        <button className="side-link">
          <Heart size={19} /> Watchlist
        </button>

        <button className="side-link">
          <TrendingUp size={19} /> Transactions
        </button>

        <div className="side-bottom">

          <div className="trust">
            <ShieldCheck size={20} />
            <div>
              <b>Secure bidding</b>
              <small>Every bid matters.</small>
            </div>
          </div>

          <div className="profile">
            <div className="avatar">A</div>
            <div>
              <b>Aarav Sharma</b>
              <small>Member account</small>
            </div>
            <ChevronRight size={17} />
          </div>

        </div>
      </aside>

      {/* Main content */}
      <main className="main-area">

        {/* Topbar */}
        <header className="topbar">

          <button className="mobile-menu">
            <Menu />
          </button>

          <div className="breadcrumb">
            Marketplace <span>/</span> Auctions
          </div>

          <div className="top-actions">

            <div className="search-box">
              <Search size={18} />
              <input
                placeholder="Search auctions..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <button className="icon-btn">
              <Bell size={19} />
              <i />
            </button>

            <div className="top-avatar">A</div>

          </div>
        </header>

        {/* Welcome section */}
        <section className="welcome">

          <div>
            <div className="eyebrow">
              <span /> THE MARKETPLACE
            </div>

            <h1>
              Discover. Bid. <span>Own.</span>
            </h1>

            <p>
              Find extraordinary deals and make them yours.
            </p>

            <button
              className="gold-btn"
              onClick={() =>
                document.getElementById("auction-grid")
                  .scrollIntoView({ behavior: "smooth" })
              }
            >
              Explore auctions <ArrowUpRight size={17} />
            </button>
          </div>

          <div className="hero-art">
            <div className="hero-circle">
              <Gavel size={100} strokeWidth={1} />
            </div>

            <div className="hero-tag">
              YOUR NEXT GREAT FIND AWAITS
            </div>
          </div>

        </section>

        {/* Dashboard statistics */}
        <section className="stats">

          <div className="stat">
            <span>ACTIVE AUCTIONS</span>
            <b>{stats.activeAuctions}</b>
            <small>
              <i className="live-dot" /> Live right now
            </small>
          </div>

          <div className="stat">
            <span>YOUR ACTIVE BIDS</span>
            <b>{stats.activeBids}</b>
            <small>Currently winning bids</small>
          </div>

          <div className="stat">
            <span>SUCCESSFUL WINS</span>
            <b>{stats.successfulWins}</b>
            <small>Completed transactions</small>
          </div>

          <div className="stat">
            <span>MARKETPLACE VALUE</span>
            <b>
              ₹{Number(stats.marketplaceValue).toLocaleString("en-IN")}
            </b>
            <small>Successful payments</small>
          </div>

        </section>

        {/* Featured auctions */}
        <section className="auction-section" id="auction-grid">

          <div className="section-heading">

            <div>
              <div className="eyebrow">CURATED FOR YOU</div>
              <h2>Featured Auctions</h2>
              <p>
                Explore products and place your next winning bid.
              </p>
            </div>

            <button className="filter-btn">
              <SlidersHorizontal size={17} /> Filters
            </button>

          </div>

          {/* Category filters */}
          <div className="categories">

            {categories.map(category => (
              <button
                key={category}
                className={
                  active === category
                    ? "category selected"
                    : "category"
                }
                onClick={() => setActive(category)}
              >
                {category}
              </button>
            ))}

          </div>

          {loading && (
            <p>Loading auctions from Oracle...</p>
          )}

          {dbError && (
            <p className="empty">
              Database error: {dbError}
            </p>
          )}

          {/* Auction cards */}
          <div className="auction-grid">

            {filtered.map(item => (
              <article className="auction-card" key={item.id}>

                <div className="product-image">

                  <img src={item.image} alt={item.name} />

                  <span className="live-badge">
                    <i />
                    {item.status === "ACTIVE"
                      ? "LIVE AUCTION"
                      : item.status}
                  </span>

                  <button className="heart-btn">
                    <Heart size={17} />
                  </button>

                </div>

                <div className="card-content">

                  <div className="product-category">
                    {item.category}
                  </div>

                  <h3>{item.name}</h3>

                  <div className="bid-info">

                    <div>
                      <small>CURRENT BID</small>
                      <b>
                        ₹{Number(item.price).toLocaleString("en-IN")}
                      </b>
                    </div>

                    <div className="time">
                      <Clock size={14} />
                      {item.time}
                    </div>

                  </div>

                  <div className="card-footer">

                    <span>{item.bids} bids placed</span>

                    <button onClick={() => openAuction(item)}>
                      View & Bid <ChevronRight size={16} />
                    </button>

                  </div>

                </div>
              </article>
            ))}

          </div>

          {!loading && filtered.length === 0 && (
            <p className="empty">
              No auctions found. Try another search.
            </p>
          )}

        </section>

        <footer>
          © 2026 BIDVAULT
          <span>BUILT FOR SMARTER BIDDING</span>
        </footer>

      </main>

      {/* Auction details modal */}
      {selected && (

        <div
          className="modal-backdrop"
          onClick={() => setSelected(null)}
        >

          <div
            className="bid-modal"
            onClick={e => e.stopPropagation()}
          >

            <button
              className="modal-close"
              onClick={() => setSelected(null)}
            >
              ×
            </button>

            <img
              src={selected.image}
              alt={selected.name}
            />

            <div className="product-category">
              {selected.category}
            </div>

            <h2>{selected.name}</h2>

            {selected.description && (
              <p>{selected.description}</p>
            )}

            <p>Current highest bid</p>

            <h2 className="modal-price">
              ₹{Number(selected.price).toLocaleString("en-IN")}
            </h2>

            <p>Seller: {selected.seller}</p>

            <p>Auction status: {selected.status}</p>

            <p>Total bids: {selected.bids}</p>

            {/* Bid input */}
            {selected.status === "ACTIVE" && (
              <>
                <label>Your bid amount (₹)</label>

                <input
                  type="number"
                  min={Number(selected.price) + 1}
                  value={bid}
                  onChange={e => setBid(e.target.value)}
                  placeholder={`More than ${selected.price}`}
                />

                <button
                  className="gold-btn bid-submit"
                  onClick={placeBid}
                >
                  Place bid <Gavel size={17} />
                </button>
              </>
            )}

            {selected.status !== "ACTIVE" && (
              <p>
                This auction is not currently accepting bids.
              </p>
            )}

            {message && (
              <p className="modal-message">{message}</p>
            )}

            {/* Bid history */}
            <div className="bid-history">

              <h3>Bid History</h3>

              {historyLoading && (
                <p>Loading bid history...</p>
              )}

              {!historyLoading && bidHistory.length === 0 && (
                <p>No bids recorded for this auction.</p>
              )}

       
{!historyLoading && bidHistory.map((record, index) => (
  <div className="history-item" key={record[0] ?? index}>
    <span>{record[5] || "Bidder"}</span>

    <b>₹{Number(record[2]).toLocaleString("en-IN")}</b>

    <small>
      {record[4]} · {new Date(record[3]).toLocaleString("en-IN")}
    </small>
  </div>
))}


          </div>
        </div>
	</div>

      )}

    </div>
  );
}

export default App;
