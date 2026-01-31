import pandas as pd
import numpy as np
import re
import os
import json
from datetime import datetime, timedelta
import pickle

class AIExpenseManager:
    def __init__(self):
        self.is_trained = True
        self.category_keywords = {
            'Food': ['coffee', 'restaurant', 'food', 'meal', 'lunch', 'dinner', 'breakfast', 'grocery', 'pizza', 'burger', 'starbucks', 'mcdonalds', 'kfc', 'subway'],
            'Transport': ['uber', 'taxi', 'gas', 'fuel', 'metro', 'bus', 'train', 'airport', 'parking', 'car', 'auto', 'rickshaw', 'ola', 'lyft'],
            'Entertainment': ['movie', 'netflix', 'spotify', 'concert', 'game', 'subscription', 'youtube', 'amazon prime', 'disney+', 'hotstar'],
            'Shopping': ['amazon', 'flipkart', 'clothes', 'shoes', 'purchase', 'buy', 'store', 'mall', 'shopping', 'myntra', 'ajio'],
            'Bills': ['electricity', 'water', 'internet', 'phone', 'rent', 'insurance', 'loan', 'emi', 'bill', 'recharge', 'broadband'],
            'Healthcare': ['doctor', 'medicine', 'hospital', 'pharmacy', 'medical', 'health', 'clinic', 'tablet', 'injection'],
            'Education': ['course', 'book', 'tuition', 'school', 'college', 'study', 'exam', 'education', 'udemy', 'coursera'],
            'Other': []  # Default category
        }
    
    def preprocess_text(self, text):
        """Simple text preprocessing"""
        if not text:
            return ""
        return text.lower().strip()
    
    def predict_category(self, description):
        """Simple keyword-based category prediction"""
        if not description:
            return {
                'category': 'Other',
                'confidence': 0.0,
                'message': 'No description provided'
            }
        
        processed_text = self.preprocess_text(description)
        
        # Count keyword matches for each category
        category_scores = {}
        for category, keywords in self.category_keywords.items():
            score = 0
            for keyword in keywords:
                if keyword in processed_text:
                    score += 1
            category_scores[category] = score
        
        # Find best category
        best_category = max(category_scores, key=category_scores.get)
        best_score = category_scores[best_category]
        
        # Calculate confidence
        confidence = min(best_score / 2.0, 1.0) if best_score > 0 else 0.1
        
        # If no keywords matched, return Other
        if best_score == 0:
            best_category = 'Other'
            confidence = 0.1
        
        return {
            'category': best_category,
            'confidence': confidence,
            'message': f'Predicted category: {best_category}'
        }
    
    def train_spending_prediction(self, expense_data):
        """Simple average-based spending prediction"""
        try:
            if not expense_data:
                return {'status': 'error', 'message': 'No data available'}
            
            df = pd.DataFrame(expense_data)
            avg_daily_spending = df['amount'].mean()
            
            return {
                'status': 'success',
                'avg_daily_spending': float(avg_daily_spending),
                'message': f'Average daily spending: ₹{avg_daily_spending:.2f}'
            }
        except Exception as e:
            return {'status': 'error', 'message': f'Training failed: {str(e)}'}
    
    def predict_monthly_spending(self, expense_data, days_ahead=30):
        """Simple spending prediction based on historical averages"""
        try:
            if not expense_data:
                return {'status': 'error', 'message': 'No expense data available'}
            
            df = pd.DataFrame(expense_data)
            avg_daily = df['amount'].mean()
            
            # Generate predictions
            predictions = []
            current_date = datetime.now()
            
            for i in range(days_ahead):
                future_date = current_date + timedelta(days=i)
                # Add some randomness to make it more realistic
                variation = np.random.normal(1.0, 0.2)  # 20% variation
                predicted_amount = avg_daily * variation
                
                predictions.append({
                    'date': future_date.strftime('%Y-%m-%d'),
                    'predicted_amount': float(max(0, predicted_amount))
                })
            
            total_predicted = sum(p['predicted_amount'] for p in predictions)
            
            return {
                'status': 'success',
                'daily_predictions': predictions,
                'total_predicted': float(total_predicted),
                'days_ahead': days_ahead,
                'message': f'Predicted total spending for next {days_ahead} days: ₹{total_predicted:.2f}'
            }
            
        except Exception as e:
            return {'status': 'error', 'message': f'Prediction failed: {str(e)}'}
    
    def generate_budget_recommendations(self, user_expenses, user_income):
        """Simple budget recommendations based on 50/30/20 rule"""
        try:
            if not user_expenses:
                return {'status': 'error', 'message': 'No expense data available'}
            
            df = pd.DataFrame(user_expenses)
            
            # Analyze spending by category
            category_spending = df.groupby('category')['amount'].sum().sort_values(ascending=False)
            
            recommendations = []
            
            # 50/30/20 rule
            needs_budget = user_income * 0.5
            wants_budget = user_income * 0.3
            savings_budget = user_income * 0.2
            
            recommendations.append({
                'type': 'overall',
                'title': '50/30/20 Budget Rule',
                'description': 'Allocate 50% for needs, 30% for wants, 20% for savings',
                'needs_budget': float(needs_budget),
                'wants_budget': float(wants_budget),
                'savings_budget': float(savings_budget)
            })
            
            # Category-specific recommendations
            needs_categories = ['Food', 'Transport', 'Bills', 'Healthcare']
            wants_categories = ['Entertainment', 'Shopping']
            
            for category, spending in category_spending.items():
                if category in needs_categories:
                    recommended = needs_budget / len(needs_categories)
                    category_type = 'need'
                elif category in wants_categories:
                    recommended = wants_budget / len(wants_categories)
                    category_type = 'want'
                else:
                    recommended = user_income * 0.05  # 5% for other categories
                    category_type = 'other'
                
                # Compare with actual spending
                if spending > recommended * 1.2:
                    adjustment = 'reduce'
                    message = f'Consider reducing {category} spending by 20%'
                elif spending < recommended * 0.8:
                    adjustment = 'increase'
                    message = f'You can increase {category} budget by 20%'
                else:
                    adjustment = 'maintain'
                    message = f'{category} spending is on track'
                
                recommendations.append({
                    'type': 'category',
                    'category': category,
                    'current_spending': float(spending),
                    'recommended_budget': float(recommended),
                    'adjustment': adjustment,
                    'message': message,
                    'category_type': category_type
                })
            
            return {
                'status': 'success',
                'recommendations': recommendations,
                'total_income': float(user_income),
                'message': 'Budget recommendations generated successfully'
            }
            
        except Exception as e:
            return {'status': 'error', 'message': f'Failed to generate recommendations: {str(e)}'}
    
    def analyze_spending_patterns(self, user_expenses):
        """Simple spending pattern analysis"""
        try:
            if not user_expenses:
                return {'status': 'error', 'message': 'No expense data available'}
            
            df = pd.DataFrame(user_expenses)
            df['date'] = pd.to_datetime(df['date'])
            
            insights = []
            
            # Monthly trend
            monthly_spending = df.groupby(df['date'].dt.to_period('M'))['amount'].sum()
            if len(monthly_spending) > 1:
                recent_trend = monthly_spending.iloc[-1] - monthly_spending.iloc[-2]
                trend_direction = 'increasing' if recent_trend > 0 else 'decreasing'
                insights.append({
                    'type': 'trend',
                    'title': 'Monthly Spending Trend',
                    'description': f'Your spending is {trend_direction} by ₹{abs(recent_trend):.2f} compared to last month',
                    'value': float(recent_trend),
                    'direction': trend_direction
                })
            
            # Top spending categories
            top_categories = df.groupby('category')['amount'].sum().sort_values(ascending=False).head(3)
            insights.append({
                'type': 'top_categories',
                'title': 'Top Spending Categories',
                'description': 'Your biggest spending areas',
                'categories': [
                    {'category': cat, 'amount': float(amount)} 
                    for cat, amount in top_categories.items()
                ]
            })
            
            # Spending frequency analysis
            days_span = (df['date'].max() - df['date'].min()).days + 1
            avg_daily_spending = df['amount'].sum() / days_span
            insights.append({
                'type': 'frequency',
                'title': 'Daily Spending Average',
                'description': f'You spend an average of ₹{avg_daily_spending:.2f} per day',
                'avg_daily': float(avg_daily_spending)
            })
            
            return {
                'status': 'success',
                'insights': insights,
                'message': 'Spending patterns analyzed successfully'
            }
            
        except Exception as e:
            return {'status': 'error', 'message': f'Analysis failed: {str(e)}'}

# Initialize AI manager
ai_manager = AIExpenseManager()
