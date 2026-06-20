const express = require("express");
const router = express.Router();

// Get all tasks
router.get("/", (req, res) => {
    res.json({
        success: true,
        message: "All tasks fetched successfully",
        tasks: []
    });
});

// Create a new task
router.post("/", (req, res) => {
    const { title, description } = req.body;

    res.status(201).json({
        success: true,
        message: "Task created successfully",
        task: {
            title,
            description
        }
    });
});

// Get task by ID
router.get("/:id", (req, res) => {
    res.json({
        success: true,
        message: `Task ${req.params.id} fetched successfully`
    });
});

// Update task
router.put("/:id", (req, res) => {
    res.json({
        success: true,
        message: `Task ${req.params.id} updated successfully`
    });
});

// Delete task
router.delete("/:id", (req, res) => {
    res.json({
        success: true,
        message: `Task ${req.params.id} deleted successfully`
    });
});

module.exports = router;