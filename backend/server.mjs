
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import oracledb from "oracledb";

dotenv.config({ path: "./backend/.env" });

const app = express();

app.use(cors());
app.use(express.json());

let pool;

// ==========================================
// ORACLE DATABASE CONNECTION
// ==========================================

async function connectDatabase() {
    pool = await oracledb.createPool({
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        connectString: process.env.DB_CONNECT_STRING,
        poolMin: 1,
        poolMax: 5,
        poolIncrement: 1
    });

    console.log("Connected to Oracle database!");
}

// ==========================================
// DATABASE HEALTH CHECK
// ==========================================

app.get("/api/health", async (req, res) => {
    let connection;

    try {
        connection = await pool.getConnection();

        const result = await connection.execute(
            "SELECT USER AS DB_USER, SYS_CONTEXT('USERENV','CON_NAME') AS DB_CONTAINER FROM DUAL"
        );

        res.json({
            success: true,
            message: "Oracle connection successful",
            database: result.rows[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });

    } finally {
        if (connection) await connection.close();
    }
});

// ==========================================
// DASHBOARD STATISTICS
// ==========================================

app.get("/api/dashboard-stats", async (req, res) => {
    let connection;

    try {
        connection = await pool.getConnection();

        const result = await connection.execute(`
            SELECT
                (SELECT COUNT(*)
                 FROM AUCTIONS
                 WHERE AUCTION_STATUS = 'ACTIVE')
                    AS ACTIVE_AUCTIONS,

                (SELECT COUNT(*)
                 FROM BIDS b
                 JOIN AUCTIONS a
                   ON b.AUCTION_ID = a.AUCTION_ID
                 WHERE b.BIDDER_ID = 5
                   AND b.BID_STATUS = 'WINNING'
                   AND a.AUCTION_STATUS = 'ACTIVE')
                    AS ACTIVE_BIDS,

                (SELECT COUNT(*)
                 FROM TRANSACTIONS
                 WHERE BUYER_ID = 5
                   AND TRANSACTION_STATUS = 'COMPLETED')
                    AS SUCCESSFUL_WINS,

                (SELECT NVL(SUM(AMOUNT), 0)
                 FROM PAYMENTS
                 WHERE PAYMENT_STATUS = 'SUCCESS')
                    AS MARKETPLACE_VALUE

            FROM DUAL
        `);

        const row = result.rows[0];

        res.json({
            success: true,
            stats: {
                activeAuctions: row[0],
                activeBids: row[1],
                successfulWins: row[2],
                marketplaceValue: row[3]
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });

    } finally {
        if (connection) await connection.close();
    }
});

// ==========================================
// GET ALL AUCTIONS
// ==========================================

app.get("/api/auctions", async (req, res) => {
    let connection;

    try {
        connection = await pool.getConnection();

        const result = await connection.execute(`
            SELECT
                a.AUCTION_ID,
                p.PRODUCT_NAME,
                p.PRODUCT_DESCRIPTION,
                p.PRODUCT_CONDITION,
                p.BASE_PRICE,
                c.CATEGORY_NAME,
                a.STARTING_PRICE,
                a.CURRENT_HIGHEST_BID,
                a.START_TIME,
                a.END_TIME,
                a.AUCTION_STATUS,
                u.FULL_NAME AS SELLER_NAME,
                (SELECT COUNT(*)
                 FROM BIDS b
                 WHERE b.AUCTION_ID = a.AUCTION_ID) AS BID_COUNT
            FROM AUCTIONS a
            JOIN PRODUCTS p
                ON a.PRODUCT_ID = p.PRODUCT_ID
            JOIN CATEGORIES c
                ON p.CATEGORY_ID = c.CATEGORY_ID
            JOIN USERS u
                ON p.SELLER_ID = u.USER_ID
            ORDER BY a.AUCTION_ID
        `);

        res.json({
            success: true,
            auctions: result.rows
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });

    } finally {
        if (connection) await connection.close();
    }
});

// ==========================================
// GET BID HISTORY FOR AN AUCTION
// ==========================================

app.get("/api/auctions/:id/bids", async (req, res) => {
    let connection;

    try {
        connection = await pool.getConnection();

        const result = await connection.execute(
            `SELECT
                b.BID_ID,
                b.AUCTION_ID,
                b.BID_AMOUNT,
                b.BID_TIME,
                b.BID_STATUS,
                u.FULL_NAME AS BIDDER_NAME
             FROM BIDS b
             JOIN USERS u
                ON b.BIDDER_ID = u.USER_ID
             WHERE b.AUCTION_ID = :id
             ORDER BY b.BID_TIME DESC`,
            {
                id: Number(req.params.id)
            }
        );

        res.json({
            success: true,
            bids: result.rows
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });

    } finally {
        if (connection) await connection.close();
    }
});

// ==========================================
// PLACE A BID
// ==========================================

app.post("/api/bids", async (req, res) => {
    let connection;

    try {
        const { auctionId, bidderId, bidAmount } = req.body;

        if (
            !Number.isInteger(Number(auctionId)) ||
            !Number.isInteger(Number(bidderId)) ||
            !Number.isFinite(Number(bidAmount)) ||
            Number(bidAmount) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid bid details"
            });
        }

        connection = await pool.getConnection();

        await connection.execute(
            `BEGIN
                PLACE_BID(
                    :auction_id,
                    :bidder_id,
                    :bid_amount
                );
             END;`,
            {
                auction_id: Number(auctionId),
                bidder_id: Number(bidderId),
                bid_amount: Number(bidAmount)
            }
        );

        await connection.commit();

        res.json({
            success: true,
            message: "Bid placed successfully!"
        });

    } catch (error) {
        if (connection) await connection.rollback();

        res.status(400).json({
            success: false,
            message: error.message
        });

    } finally {
        if (connection) await connection.close();
    }
});

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

connectDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(
                `BidVault backend running at http://localhost:${PORT}`
            );
        });
    })
    .catch(error => {
        console.error(
            "Oracle connection failed:",
            error.message
        );

        process.exit(1);
    });
