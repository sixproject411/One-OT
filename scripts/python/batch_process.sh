#!/bin/bash
# Batch Processor untuk ekstrak data EEPE PDN dari semua file Excel
# Usage: ./batch_process.sh

echo "=========================================="
echo "EEPE PDN BATCH PROCESSOR"
echo "=========================================="
echo ""

# Directory containing Excel files
EXCEL_DIR="/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/EEPE PDN"
OUTPUT_DIR="/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/output"
SCRIPT_PATH="/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/extract_total_column.py"

# Buat output directory jika belum ada
mkdir -p "$OUTPUT_DIR"

echo "📁 Output directory: $OUTPUT_DIR"
echo ""

# Hitung total file
total_files=$(ls -1 "$EXCEL_DIR"/EEPE\ PDN\ *.xlsx 2>/dev/null | wc -l)
echo "📊 Total file Excel ditemukan: $total_files"
echo ""

# Counter
counter=1
success=0
failed=0

# Loop melalui semua file Excel
for excel_file in "$EXCEL_DIR"/EEPE\ PDN\ *.xlsx; do
    if [ -f "$excel_file" ]; then
        filename=$(basename "$excel_file")
        echo "[$counter/$total_files] Processing: $filename"
        
        # Generate output filename
        csv_name=$(basename "$excel_file" .xlsx).csv
        output_path="$OUTPUT_DIR/$csv_name"
        
        # Jalankan Python script
        source /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/activate
        python "$SCRIPT_PATH" "$excel_file" --csv-only --output "$output_path"
        
        if [ $? -eq 0 ]; then
            echo "  ✅ Success: $csv_name"
            ((success++))
        else
            echo "  ❌ Failed: $filename"
            ((failed++))
        fi
        
        echo ""
        ((counter++))
    fi
done

echo "=========================================="
echo "BATCH PROCESSING COMPLETE"
echo "=========================================="
echo "✅ Success: $success files"
echo "❌ Failed: $failed files"
echo "📁 Output: $OUTPUT_DIR"
echo ""
echo "Files generated:"
ls -lh "$OUTPUT_DIR"/*.csv 2>/dev/null | awk '{print "  - " $9 " (" $5 ")"}'
