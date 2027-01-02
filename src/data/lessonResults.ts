// Made by scripts/lesson-results.mjs. Do not edit by hand.
export interface LessonResult { columns: string[]; rows: (string | number | null)[][] }

export const lessonResults: Record<string, LessonResult[]> = {
 "select": [
  {
   "columns": ["name", "location"],
   "rows": [
    ["Engineering", "New York"],
    ["Marketing", "Los Angeles"],
    ["Sales", "Chicago"],
    ["HR", "New York"],
    ["Finance", "Boston"],
    ["Research", "San Francisco"]
   ]
  },
  {
   "columns": ["club", "members"],
   "rows": [
    ["Coding Club", 45],
    ["Math League", 30],
    ["Astronomy Club", 22],
    ["Robotics Team", 18],
    ["Green Campus", 38],
    ["Chess Club", 25]
   ]
  },
  {
   "columns": ["location"],
   "rows": [
    ["New York"],
    ["Los Angeles"],
    ["Chicago"],
    ["Boston"],
    ["San Francisco"]
   ]
  }
 ],
 "where": [
  {
   "columns": ["name", "price"],
   "rows": [
    ["Yoga Mat", 29.99],
    ["Notebook Set", 12.99],
    ["Water Bottle", 24.99],
    ["Candle Set", 19.99],
    ["Resistance Bands", 17.99]
   ]
  },
  {
   "columns": ["name", "category", "stock"],
   "rows": [
    ["Water Bottle", "Sports", 275],
    ["Resistance Bands", "Sports", 420]
   ]
  },
  {
   "columns": ["id", "total_amount", "shipping_city"],
   "rows": [
    [3, 94.98, "Chicago"],
    [10, 47.98, "Chicago"]
   ]
  }
 ],
 "like": [
  {
   "columns": ["code", "title"],
   "rows": [
    ["CS101", "Intro to Programming"],
    ["CS301", "Data Structures"],
    ["CS401", "Database Systems"],
    ["CS201", "Algorithms"]
   ]
  },
  {
   "columns": ["name", "category"],
   "rows": [
    ["Coding Club", "Academic"],
    ["Astronomy Club", "Academic"],
    ["Chess Club", "Recreation"]
   ]
  },
  {
   "columns": ["name"],
   "rows": [
    ["Carlos Gomez"],
    ["Hannah Lee"],
    ["Nadia Volkov"]
   ]
  }
 ],
 "order-by-limit": [
  {
   "columns": ["name", "country", "rating"],
   "rows": [
    ["EcoSupply", "Germany", 4.9],
    ["TechParts Inc", "USA", 4.5],
    ["FastShip Co", "Canada", 4.2],
    ["Global Goods", "China", 3.8],
    ["BudgetSource", "India", 3.5]
   ]
  },
  {
   "columns": ["title", "department", "credits"],
   "rows": [
    ["Algorithms", "Computer Science", 4],
    ["Calculus I", "Mathematics", 4],
    ["Classical Mechanics", "Physics", 4],
    ["Data Structures", "Computer Science", 4],
    ["Linear Algebra", "Mathematics", 4],
    ["Organic Chemistry", "Chemistry", 4],
    ["Cell Biology", "Biology", 3],
    ["Database Systems", "Computer Science", 3],
    ["Intro to Programming", "Computer Science", 3],
    ["Statistics", "Mathematics", 3]
   ]
  },
  {
   "columns": ["name", "stock"],
   "rows": [
    ["Notebook Set", 500],
    ["Resistance Bands", 420],
    ["Candle Set", 340]
   ]
  },
  {
   "columns": ["name", "stock"],
   "rows": [
    ["USB-C Hub", 312],
    ["Water Bottle", 275],
    ["Running Shoes", 230]
   ]
  }
 ],
 "null": [
  {
   "columns": ["name", "start_date", "end_date"],
   "rows": [
    ["CRM Upgrade", "2023-06-01", null],
    ["AI Research", "2022-01-01", null],
    ["Onboarding Portal", "2023-07-01", null]
   ]
  },
  {
   "columns": ["name", "end_date"],
   "rows": [
    ["Apollo Platform", "2023-12-31"],
    ["Brand Refresh", "2023-09-30"],
    ["CRM Upgrade", "still running"],
    ["AI Research", "still running"],
    ["Budget Automation", "2023-10-31"],
    ["Onboarding Portal", "still running"]
   ]
  },
  {
   "columns": ["all_students", "with_dorm"],
   "rows": [
    [15, 13]
   ]
  }
 ],
 "aggregate-functions": [
  {
   "columns": ["clubs", "total_budget", "largest_club"],
   "rows": [
    [3, 4300, 45]
   ]
  },
  {
   "columns": ["average", "rounded"],
   "rows": [
    [4.18, 4.2]
   ]
  },
  {
   "columns": ["customers", "cities"],
   "rows": [
    [10, 7]
   ]
  }
 ],
 "group-by": [
  {
   "columns": ["tier", "customers"],
   "rows": [
    ["gold", 2],
    ["platinum", 2],
    ["regular", 4],
    ["silver", 2]
   ]
  },
  {
   "columns": ["category", "products", "avg_price"],
   "rows": [
    ["Electronics", 4, 92.49],
    ["Kitchen", 2, 64.99],
    ["Health", 1, 59.99],
    ["Apparel", 2, 59.99],
    ["Home", 2, 29.99],
    ["Sports", 3, 24.32],
    ["Stationery", 1, 12.99]
   ]
  },
  {
   "columns": ["semester", "department", "courses"],
   "rows": [
    ["Fall 2024", "Biology", 1],
    ["Fall 2024", "Chemistry", 1],
    ["Fall 2024", "Computer Science", 3],
    ["Fall 2024", "Mathematics", 2],
    ["Fall 2024", "Physics", 1],
    ["Spring 2024", "Computer Science", 1],
    ["Spring 2024", "Mathematics", 1]
   ]
  }
 ],
 "having-vs-where": [
  {
   "columns": ["shipping_city", "orders"],
   "rows": [
    ["Chicago", 3],
    ["Los Angeles", 3],
    ["New York", 4]
   ]
  },
  {
   "columns": ["shipping_city", "sales"],
   "rows": [
    ["New York", 462.93],
    ["Los Angeles", 364.96],
    ["Boston", 224.98]
   ]
  }
 ],
 "joins": [
  {
   "columns": ["product", "supplier", "country"],
   "rows": [
    ["Coffee Maker", "EcoSupply", "Germany"],
    ["Desk Lamp", "EcoSupply", "Germany"],
    ["Candle Set", "EcoSupply", "Germany"]
   ]
  },
  {
   "columns": ["department", "active_project"],
   "rows": [
    ["Engineering", null],
    ["Marketing", null],
    ["Sales", "CRM Upgrade"],
    ["HR", "Onboarding Portal"],
    ["Finance", null],
    ["Research", "AI Research"]
   ]
  },
  {
   "columns": ["student_1", "student_2"],
   "rows": [
    ["Carlos Gomez", "Ivan Petrov"],
    ["Carlos Gomez", "Owen Campbell"],
    ["Ivan Petrov", "Owen Campbell"]
   ]
  }
 ],
 "subqueries-exists": [
  {
   "columns": ["name", "budget"],
   "rows": [
    ["Coding Club", 2000],
    ["Robotics Team", 5000]
   ]
  },
  {
   "columns": ["name", "city"],
   "rows": [
    ["Sophie Turner", "New York"],
    ["Marcus Chen", "Los Angeles"],
    ["James Wilson", "Houston"],
    ["Omar Farouk", "Boston"]
   ]
  },
  {
   "columns": ["name"],
   "rows": [
    ["EcoSupply"]
   ]
  },
  {
   "columns": ["name"],
   "rows": [
    ["EcoSupply"],
    ["FastShip Co"]
   ]
  }
 ],
 "cte-with": [
  {
   "columns": ["shipping_city", "sales"],
   "rows": [
    ["New York", 462.93],
    ["Los Angeles", 364.96]
   ]
  },
  {
   "columns": ["name", "total_hours", "budget_per_hour"],
   "rows": [
    ["AI Research", 1150, 696],
    ["CRM Upgrade", 500, 400],
    ["Apollo Platform", 1330, 376],
    ["Brand Refresh", 650, 231]
   ]
  }
 ],
 "window-functions": [
  {
   "columns": ["category", "name", "price", "price_rank"],
   "rows": [
    ["Electronics", "Smart Watch", 199.99, 1],
    ["Electronics", "Wireless Headphones", 89.99, 2],
    ["Electronics", "Gaming Mouse", 44.99, 3],
    ["Electronics", "USB-C Hub", 34.99, 4],
    ["Sports", "Yoga Mat", 29.99, 1],
    ["Sports", "Water Bottle", 24.99, 2],
    ["Sports", "Resistance Bands", 17.99, 3]
   ]
  },
  {
   "columns": ["name", "salary", "row_num", "rank_num", "dense_num"],
   "rows": [
    ["Eve Davis", 110000, 1, 1, 1],
    ["Alice Johnson", 95000, 2, 2, 2],
    ["Liam Jackson", 95000, 3, 2, 2],
    ["Iris Taylor", 88000, 4, 4, 3],
    ["Bob Smith", 82000, 5, 5, 4]
   ]
  },
  {
   "columns": ["order_date", "total_amount", "previous_order"],
   "rows": [
    ["2024-01-10", 124.98, null],
    ["2024-02-01", 44.99, 124.98],
    ["2024-04-05", 239.98, 44.99]
   ]
  }
 ]
};
