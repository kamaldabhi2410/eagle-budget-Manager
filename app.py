from flask import Flask, request, jsonify, session
from flask_cors import CORS
from datetime import datetime, timedelta
from functools import wraps
import secrets
import string
import hashlib

# Import Firebase and AI modules
from firebase_config import get_firestore_client, server_timestamp
from ai_models import ai_manager

app = Flask(__name__)
app.secret_key = 'your-secret-key-here-change-in-production'
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_COOKIE_SECURE'] = False
app.config['PERMANENT_SESSION_LIFETIME'] = 3600  # 1 hour
CORS(app, supports_credentials=True)

firestore_db = get_firestore_client()

# Authentication decorators
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({"error": "Authentication required", "status": "error"}), 401
        return f(*args, **kwargs)
    return decorated_function

def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({"error": "Authentication required", "status": "error"}), 401
        
        user_doc = firestore_db.collection("users").document(session['user_id']).get()
        user = user_doc.to_dict() if user_doc.exists else None
        
        if not user or not user['is_admin']:
            return jsonify({"error": "Admin access required", "status": "error"}), 403
        
        return f(*args, **kwargs)
    return decorated_function

# Health check endpoint
@app.route("/health", methods=["GET"])
def health_check():
    return jsonify({
        "message": "Server is running", 
        "status": "healthy",
        "database": "Firebase Firestore",
        "ai_models": "ready" if ai_manager.is_trained else "not_ready"
    })

# User registration endpoint
@app.route("/register", methods=["POST"])
def register():
    try:
        data = request.json
        username = data.get('username')
        email = data.get('email')
        
        if not username or not email:
            return jsonify({"error": "Username and email are required", "status": "error"}), 400
        
        # Generate temporary password
        temp_password = ''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(8))
        password_hash = hashlib.sha256(temp_password.encode()).hexdigest()
        
        existing_username = firestore_db.collection("users").where("username", "==", username).limit(1).get()
        existing_email = firestore_db.collection("users").where("email", "==", email).limit(1).get()
        if existing_username or existing_email:
            return jsonify({"error": "Username or email already exists", "status": "error"}), 400

        user_ref = firestore_db.collection("users").document()
        user_ref.set({
            "username": username,
            "email": email,
            "password_hash": password_hash,
            "is_admin": False,
            "is_approved": True,
            "first_login": False,
            "created_at": server_timestamp()
        })

        firestore_db.collection("admin_notifications").add({
            "user_id": user_ref.id,
            "message": f"New user registered: {username} ({email}) - Password: {temp_password}",
            "notification_type": "registration",
            "is_read": False,
            "created_at": server_timestamp()
        })
        
        return jsonify({
            "message": "Registration successful! Your password is ready.",
            "status": "success",
            "password": temp_password,
            "username": username,
            "email": email
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# User login endpoint
@app.route("/login", methods=["POST"])
def login():
    try:
        data = request.json
        username = data.get('username')
        password = data.get('password')
        
        if not username or not password:
            return jsonify({"error": "Username and password are required", "status": "error"}), 400
        
        password_hash = hashlib.sha256(password.encode()).hexdigest()
        
        user_docs = firestore_db.collection("users").where("username", "==", username).limit(1).get()
        user_doc = user_docs[0] if user_docs else None
        user = user_doc.to_dict() if user_doc else None
        if not user or user.get('password_hash') != password_hash:
            return jsonify({"error": "Invalid username or password", "status": "error"}), 401

        session['user_id'] = user_doc.id
        session['username'] = user['username']
        session['is_admin'] = user.get('is_admin', False)
        session['first_login'] = user.get('first_login', False)
        
        return jsonify({
            "message": "Login successful!",
            "status": "success",
            "user": {
                "id": user_doc.id,
                "username": user['username'],
                "is_admin": bool(user.get('is_admin', False)),
                "first_login": bool(user.get('first_login', False))
            }
        })
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Logout endpoint
@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out successfully", "status": "success"})

# AI Category Prediction endpoint
@app.route("/predict-category", methods=["POST"])
def predict_category():
    try:
        data = request.json
        description = data.get('description')
        
        if not description:
            return jsonify({"error": "Description is required", "status": "error"}), 400
        
        # Get AI prediction
        prediction = ai_manager.predict_category(description)
        
        return jsonify({
            "status": "success",
            "prediction": prediction,
            "message": prediction['message']
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Add expense endpoint with AI integration
@app.route("/add-expense", methods=["POST"])
@login_required
def add_expense():
    try:
        data = request.json
        amount = data.get('amount')
        description = data.get('description')
        
        if not amount or not description:
            return jsonify({"error": "Amount and description are required", "status": "error"}), 400
        
        # Use AI to predict category if not provided
        category = data.get('category')
        confidence_score = 0.0
        
        if not category or category == 'Uncategorized':
            # Get AI prediction
            prediction = ai_manager.predict_category(description)
            category = prediction['category']
            confidence_score = prediction['confidence']
        
        date = data.get('date', datetime.now().strftime('%Y-%m-%d'))
        user_id = session['user_id']
        
        expense_ref = firestore_db.collection("expenses").document()
        expense_ref.set({
            "user_id": user_id,
            "amount": float(amount),
            "description": description,
            "category": category,
            "date": date,
            "ai_confidence_score": float(confidence_score),
            "created_at": server_timestamp()
        })
        
        return jsonify({
            "message": "Expense added successfully", 
            "status": "success",
            "expense_id": expense_ref.id,
            "ai_predicted_category": category,
            "ai_confidence": confidence_score
        })
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Get expenses endpoint
@app.route("/get-expenses", methods=["GET"])
@login_required
def get_expenses():
    try:
        user_id = session['user_id']
        expense_docs = firestore_db.collection("expenses").where("user_id", "==", user_id).get()
        expenses = []
        for doc in expense_docs:
            data = doc.to_dict()
            expenses.append({
                "id": doc.id,
                "amount": float(data.get("amount", 0)),
                "description": data.get("description", ""),
                "category": data.get("category", ""),
                "date": data.get("date", ""),
                "ai_confidence_score": float(data.get("ai_confidence_score", 0)) if data.get("ai_confidence_score") is not None else None,
                "created_at": data.get("created_at").isoformat() if data.get("created_at") else None
            })

        expenses.sort(key=lambda item: (item.get("date", ""), item.get("created_at") or ""), reverse=True)
        
        return jsonify({"status": "success", "expenses": expenses})
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Delete expense endpoint
@app.route("/delete-expense/<int:expense_id>", methods=["DELETE"])
@login_required
def delete_expense(expense_id):
    try:
        user_id = session['user_id']
        expense_doc = firestore_db.collection("expenses").document(str(expense_id)).get()
        expense = expense_doc.to_dict() if expense_doc.exists else None
        if not expense or expense.get("user_id") != user_id:
            return jsonify({"error": "Expense not found or access denied", "status": "error"}), 404
        firestore_db.collection("expenses").document(str(expense_id)).delete()
        
        return jsonify({"message": "Expense deleted successfully", "status": "success"})
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Summary and analytics endpoint
@app.route("/summary", methods=["GET"])
@login_required
def get_summary():
    try:
        user_id = session['user_id']
        expense_docs = firestore_db.collection("expenses").where("user_id", "==", user_id).get()
        expenses = [doc.to_dict() for doc in expense_docs]

        category_map = {}
        monthly_map = {}
        today = datetime.now().strftime('%Y-%m-%d')
        today_total = 0.0

        for expense in expenses:
            category = expense.get("category", "Uncategorized")
            amount = float(expense.get("amount", 0))
            date_value = expense.get("date", "")

            category_entry = category_map.setdefault(category, {"category": category, "count": 0, "total": 0.0})
            category_entry["count"] += 1
            category_entry["total"] += amount

            if date_value:
                month_key = date_value[:7]
                monthly_entry = monthly_map.setdefault(month_key, {"month": month_key, "count": 0, "total": 0.0})
                monthly_entry["count"] += 1
                monthly_entry["total"] += amount

            if date_value == today:
                today_total += amount

        categories = []
        for entry in category_map.values():
            entry["average"] = entry["total"] / entry["count"] if entry["count"] else 0
            categories.append(entry)

        monthly_trends = sorted(monthly_map.values(), key=lambda item: item["month"], reverse=True)[:12]
        total_expenses = sum(entry["count"] for entry in categories)
        total_amount = sum(entry["total"] for entry in categories)
        
        return jsonify({
            "status": "success",
            "summary": {
                "total_expenses": total_expenses,
                "total_amount": float(total_amount),
                "today_expenses": float(today_total),
                "categories": categories,
                "monthly_trends": monthly_trends
            }
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# AI Spending Prediction endpoint
@app.route("/ai/spending-prediction", methods=["GET"])
@login_required
def get_spending_prediction():
    try:
        user_id = session['user_id']
        days_ahead = request.args.get('days', 30, type=int)
        
        expense_docs = firestore_db.collection("expenses").where("user_id", "==", user_id).get()
        expenses = []
        for doc in expense_docs:
            data = doc.to_dict()
            expenses.append({
                'date': data.get('date', ''),
                'amount': float(data.get('amount', 0)),
                'category': data.get('category', '')
            })
        
        if not expenses:
            return jsonify({
                "status": "error",
                "message": "Not enough expense data for prediction"
            }), 400
        
        # Get predictions
        prediction = ai_manager.predict_monthly_spending(expenses, days_ahead)
        
        return jsonify({
            "status": "success",
            "prediction": prediction
        })
            
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# AI Budget Recommendations endpoint
@app.route("/ai/budget-recommendations", methods=["GET"])
@login_required
def get_budget_recommendations():
    try:
        user_id = session['user_id']
        
        expense_docs = firestore_db.collection("expenses").where("user_id", "==", user_id).get()
        expenses = []
        for doc in expense_docs:
            data = doc.to_dict()
            expenses.append({
                'amount': float(data.get('amount', 0)),
                'category': data.get('category', ''),
                'date': data.get('date', '')
            })

        current_month = datetime.now().strftime('%Y-%m')
        income_docs = firestore_db.collection("income").where("user_id", "==", user_id).where("month", "==", current_month).get()
        monthly_income = sum(float(doc.to_dict().get("amount", 0)) for doc in income_docs) or 50000
        
        if not expenses:
            return jsonify({
                "status": "error",
                "message": "Not enough expense data for recommendations"
            }), 400
        
        # Get AI recommendations
        recommendations = ai_manager.generate_budget_recommendations(expenses, monthly_income)
        
        return jsonify({
            "status": "success",
            "recommendations": recommendations,
            "monthly_income": monthly_income
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# AI Spending Insights endpoint
@app.route("/ai/spending-insights", methods=["GET"])
@login_required
def get_spending_insights():
    try:
        user_id = session['user_id']
        
        expense_docs = firestore_db.collection("expenses").where("user_id", "==", user_id).get()
        expenses = []
        for doc in expense_docs:
            data = doc.to_dict()
            expenses.append({
                'amount': float(data.get('amount', 0)),
                'category': data.get('category', ''),
                'date': data.get('date', '')
            })
        
        if not expenses:
            return jsonify({
                "status": "error",
                "message": "Not enough expense data for insights"
            }), 400
        
        # Get AI insights
        insights = ai_manager.analyze_spending_patterns(expenses)
        
        return jsonify({
            "status": "success",
            "insights": insights
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Budget management endpoints
@app.route("/budget", methods=["POST"])
@login_required
def set_budget():
    try:
        data = request.json
        category = data.get('category')
        amount = data.get('amount')
        month = data.get('month', datetime.now().strftime('%Y-%m'))
        user_id = session['user_id']
        
        budget_query = firestore_db.collection("budgets").where("user_id", "==", user_id).where("category", "==", category).where("month", "==", month).limit(1).get()
        if budget_query:
            budget_doc = budget_query[0]
            budget_id = budget_doc.id
            firestore_db.collection("budgets").document(budget_id).update({
                "budget_amount": float(amount),
                "updated_at": server_timestamp()
            })
        else:
            budget_ref = firestore_db.collection("budgets").document()
            budget_ref.set({
                "user_id": user_id,
                "category": category,
                "budget_amount": float(amount),
                "month": month,
                "created_at": server_timestamp(),
                "updated_at": server_timestamp()
            })
            budget_id = budget_ref.id
        
        return jsonify({
            "message": "Budget set successfully",
            "status": "success",
            "budget_id": budget_id
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

@app.route("/budget", methods=["GET"])
@login_required
def get_budgets():
    try:
        user_id = session['user_id']
        month = request.args.get('month', datetime.now().strftime('%Y-%m'))
        
        budget_docs = firestore_db.collection("budgets").where("user_id", "==", user_id).where("month", "==", month).get()
        budgets = []
        for doc in budget_docs:
            data = doc.to_dict()
            budgets.append({
                "id": doc.id,
                "category": data.get("category", ""),
                "budget_amount": float(data.get("budget_amount", 0)),
                "created_at": data.get("created_at").strftime('%Y-%m-%d') if data.get("created_at") else None
            })
        
        return jsonify({
            "status": "success",
            "budgets": budgets
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Income management endpoints
@app.route("/income", methods=["POST"])
@login_required
def set_income():
    try:
        data = request.json
        source = data.get('source')
        amount = data.get('amount')
        month = data.get('month', datetime.now().strftime('%Y-%m'))
        user_id = session['user_id']
        
        income_ref = firestore_db.collection("income").document()
        income_ref.set({
            "user_id": user_id,
            "source": source,
            "amount": float(amount),
            "month": month,
            "created_at": server_timestamp(),
            "updated_at": server_timestamp()
        })
        income_id = income_ref.id
        
        return jsonify({
            "message": "Income set successfully",
            "status": "success",
            "income_id": income_id
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

@app.route("/income", methods=["GET"])
@login_required
def get_income():
    try:
        user_id = session['user_id']
        month = request.args.get('month', datetime.now().strftime('%Y-%m'))
        
        income_docs = firestore_db.collection("income").where("user_id", "==", user_id).where("month", "==", month).get()
        income_records = []
        for doc in income_docs:
            data = doc.to_dict()
            income_records.append({
                "id": doc.id,
                "source": data.get("source", ""),
                "amount": float(data.get("amount", 0)),
                "month": data.get("month", month),
                "created_at": data.get("created_at").strftime('%Y-%m-%d') if data.get("created_at") else None
            })
        
        return jsonify({
            "status": "success",
            "income": income_records
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

# Admin endpoints
@app.route("/admin/current-users", methods=["GET"])
def get_current_users():
    try:
        user_docs = firestore_db.collection("users").get()
        expense_docs = firestore_db.collection("expenses").get()
        expense_list = [doc.to_dict() | {"id": doc.id} for doc in expense_docs]

        users = []
        for doc in user_docs:
            data = doc.to_dict()
            user_expenses = [exp for exp in expense_list if exp.get("user_id") == doc.id]
            total_spent = sum(float(exp.get("amount", 0)) for exp in user_expenses)
            users.append({
                "id": doc.id,
                "username": data.get("username", ""),
                "email": data.get("email", ""),
                "is_admin": bool(data.get("is_admin", False)),
                "is_approved": bool(data.get("is_approved", True)),
                "created_at": data.get("created_at").isoformat() if data.get("created_at") else None,
                "expense_count": len(user_expenses),
                "total_spent": float(total_spent)
            })

        users.sort(key=lambda item: item.get("created_at") or "", reverse=True)
        
        return jsonify({"status": "success", "users": users})
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

@app.route("/admin-notifications", methods=["GET"])
def get_admin_notifications():
    try:
        notification_docs = firestore_db.collection("admin_notifications").get()
        notifications = []
        for doc in notification_docs:
            data = doc.to_dict()
            user_doc = firestore_db.collection("users").document(data.get("user_id", "")).get() if data.get("user_id") else None
            username = user_doc.to_dict().get("username", "") if user_doc and user_doc.exists else None
            notifications.append({
                "id": doc.id,
                "message": data.get("message", ""),
                "is_read": bool(data.get("is_read", False)),
                "notification_type": data.get("notification_type", "general"),
                "created_at": data.get("created_at").isoformat() if data.get("created_at") else None,
                "username": username
            })

        notifications.sort(key=lambda item: item.get("created_at") or "", reverse=True)
        notifications = notifications[:50]
        
        return jsonify({"status": "success", "notifications": notifications})
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

@app.route("/admin/analytics", methods=["GET"])
def get_analytics():
    try:
        user_docs = firestore_db.collection("users").get()
        expense_docs = firestore_db.collection("expenses").get()
        expenses = [doc.to_dict() | {"id": doc.id} for doc in expense_docs]

        total_users = len(user_docs)
        pending_users = sum(1 for doc in user_docs if not doc.to_dict().get("is_approved", True))
        total_expenses_count = len(expenses)
        total_expenses_amount = sum(float(exp.get("amount", 0)) for exp in expenses)

        monthly_map = {}
        category_map = {}
        user_map = {}
        for exp in expenses:
            amount = float(exp.get("amount", 0))
            category = exp.get("category", "Uncategorized")
            created_at = exp.get("created_at")
            month_key = created_at.strftime('%Y-%m') if created_at else None
            if month_key:
                monthly_entry = monthly_map.setdefault(month_key, {"month": month_key, "count": 0, "total": 0.0})
                monthly_entry["count"] += 1
                monthly_entry["total"] += amount

            category_entry = category_map.setdefault(category, {"category": category, "count": 0, "total": 0.0})
            category_entry["count"] += 1
            category_entry["total"] += amount

            user_id = exp.get("user_id")
            user_entry = user_map.setdefault(user_id, {"username": "", "expense_count": 0, "total_spent": 0.0})
            user_entry["expense_count"] += 1
            user_entry["total_spent"] += amount

        monthly_trend = sorted(monthly_map.values(), key=lambda item: item["month"], reverse=True)[:12]
        category_breakdown = sorted(category_map.values(), key=lambda item: item["total"], reverse=True)

        user_docs_map = {doc.id: doc.to_dict() for doc in user_docs}
        user_activity = []
        for user_id, data in user_map.items():
            username = user_docs_map.get(user_id, {}).get("username", "")
            user_activity.append({
                "username": username,
                "expense_count": data["expense_count"],
                "total_spent": float(data["total_spent"])
            })
        user_activity = sorted(user_activity, key=lambda item: item["total_spent"], reverse=True)[:10]
        
        return jsonify({
            "status": "success",
            "total_users": total_users,
            "pending_users": pending_users,
            "total_expenses_count": total_expenses_count,
            "total_expenses_amount": float(total_expenses_amount) if total_expenses_amount else 0,
            "monthly_trend": monthly_trend,
            "category_breakdown": category_breakdown,
            "user_activity": user_activity
        })
        
    except Exception as e:
        return jsonify({"error": str(e), "status": "error"}), 400

if __name__ == "__main__":
    print("AI Expense Tracker (Firebase + AI) starting...")
    print("Firestore database ready")
    print("AI models ready")
    app.run(debug=True, host='0.0.0.0', port=5000)
