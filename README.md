📘 Smart Task Analyzer

A mini-application built using Django + Vanilla JavaScript that helps users prioritize tasks using a custom scoring algorithm.

🚀 Features
✔ Smart Priority Algorithm

Each task is scored based on:

Factor	Description
Urgency	Based on due date; overdue tasks get highest boost
Importance	Weighted heavily because high-impact tasks matter most
Effort	Quick tasks receive a small bonus
Dependencies	Tasks blocked by others receive a penalty

The final Smart Balance Score determines what the user should work on first.

🧮 Scoring Logic (How It Works)

This assignment requires demonstrating analytical thinking.
Here’s the exact logic used in the scoring engine:

🔹 Urgency (Most Important)

Urgency reflects how close or overdue a task is.

Overdue → +100 points

Due within 3 days → +50 points

Reasoning:

Deadlines drive real-world decisions. Even if a task has low importance or high effort, urgent items must be prioritized.

🔹 Importance
score += importance * 5


Reasoning:

High-impact tasks matter more. Multiplying by 5 ensures importance significantly affects priority.

🔹 Effort (Quick Wins)

If estimated_hours < 2:

score += 10


Reasoning:

Small tasks provide momentum and clear mental space quickly.

🔹 Dependencies
score -= 5 * number_of_dependencies


Reasoning:

Blocked tasks should not be recommended before unblocked tasks.

🧠 Sorting Strategies (Frontend)

The frontend supports four modes:

Mode	Behavior
Smart Balance	Uses the scoring algorithm
Fastest Wins	Lowest estimated hours
High Impact	Sorts by importance score
Deadline Driven	Closest due date first
🖥 Project Structure
task-analyzer/
├── backend/
├── tasks/
├── frontend/
│   ├── index.html
│   ├── styles.css
│   ├── script.js
├── manage.py
├── README.md
└── requirements.txt

🔧 Backend Setup (Django)
1. Activate virtual environment

Windows

venv\Scripts\activate


Mac/Linux

source venv/bin/activate

2. Install dependencies
pip install -r requirements.txt


If missing:

pip install python-dateutil

3. Run server
python manage.py runserver


Backend URL:

http://127.0.0.1:8000/api/tasks/

🌐 Frontend (Pure HTML/JS)

Direct:

frontend/index.html


Or run static server:

cd frontend
python -m http.server 5173


Frontend:

http://127.0.0.1:5173/

📡 API Documentation
1. Analyze Tasks
POST /api/tasks/analyze/

2. Suggest Top 3
GET /api/tasks/suggest/

3. Create Task
POST /api/tasks/create/

4. List All Tasks
GET /api/tasks/list/

🧪 Edge Case Handling
✔ Task due in 1990

Marked as overdue

Score +100

Explanation: “Task is overdue”

✔ Missing importance

Default: 5

Explanation: “Importance missing → defaulted to 5”

✔ Invalid date

Treated as None

Explanation: “Invalid date format ignored”