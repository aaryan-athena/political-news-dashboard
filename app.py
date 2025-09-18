from flask import Flask, render_template, request, jsonify
from utils import fetch_articles, simple_cluster_themes, analyze_bias
import json
import os

# Load environment variables from a .env file if present
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    # python-dotenv is optional; environment variables can be provided by the system
    pass

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/firebase-config')
def firebase_config():
    """Return Firebase web config built from environment variables.

    Set the following environment variables to enable client-side Firebase analytics:
    - FIREBASE_API_KEY
    - FIREBASE_AUTH_DOMAIN
    - FIREBASE_PROJECT_ID
    - FIREBASE_APP_ID
    - FIREBASE_MEASUREMENT_ID
    """
    keys = [
        'FIREBASE_API_KEY',
        'FIREBASE_AUTH_DOMAIN',
        'FIREBASE_PROJECT_ID',
        'FIREBASE_APP_ID',
        'FIREBASE_MEASUREMENT_ID'
    ]

    if all(os.getenv(k) for k in keys):
        cfg = {
            'firebase': {
                'apiKey': os.getenv('FIREBASE_API_KEY'),
                'authDomain': os.getenv('FIREBASE_AUTH_DOMAIN'),
                'projectId': os.getenv('FIREBASE_PROJECT_ID'),
                'appId': os.getenv('FIREBASE_APP_ID'),
                'measurementId': os.getenv('FIREBASE_MEASUREMENT_ID')
            }
        }
    else:
        cfg = {'firebase': None}

    return jsonify(cfg)

@app.route('/api/articles')
def get_articles():
    days = int(request.args.get('days', 3))
    
    try:
        # Fetch and process articles
        df = fetch_articles(days)
        if df.empty:
            return jsonify({'error': 'No articles found', 'articles': []})
        
        df = simple_cluster_themes(df)
        summary, percent, blindspots = analyze_bias(df)
        
        # Convert DataFrame to JSON-friendly format
        articles_data = []
        for topic in df['topic_name'].unique():
            topic_df = df[df['topic_name'] == topic]
            bias_distribution = topic_df['bias'].value_counts(normalize=True).mul(100).round(1).to_dict()
            
            articles = []
            for _, row in topic_df.iterrows():
                articles.append({
                    'title': row['title'],
                    'summary': row['summary'],
                    'link': row['link'],
                    'source': row['source'],
                    'bias': row['bias'],
                    'published': row['published'].strftime('%Y-%m-%d %H:%M') if hasattr(row['published'], 'strftime') else str(row['published'])
                })
            
            articles_data.append({
                'topic': topic,
                'total_articles': len(topic_df),
                'bias_distribution': bias_distribution,
                'articles': articles
            })
        
        # Calculate overall bias distribution
        overall_bias = df['bias'].value_counts(normalize=True).mul(100).round(1).to_dict()
        
        return jsonify({
            'success': True,
            'topics': articles_data,
            'overall_bias': overall_bias,
            'blindspots': blindspots,
            'total_articles': len(df)
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'articles': []})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
