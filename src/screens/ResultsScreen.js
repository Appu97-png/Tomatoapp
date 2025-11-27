import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Image,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { saveScanResult } from '../utils/storage';

export default function ResultsScreen({ route, navigation }) {
  const { imageUri, analysisResult } = route.params;

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'Healthy':
        return '#4CAF50';
      case 'Mild Infection':
        return '#FF9800';
      case 'Severe':
        return '#F44336';
      default:
        return '#666';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'Healthy':
        return 'checkmark-circle';
      case 'Mild Infection':
        return 'warning';
      case 'Severe':
        return 'alert-circle';
      default:
        return 'help-circle';
    }
  };

  const handleSaveResult = async () => {
    try {
      await saveScanResult({
        imageUri,
        analysisResult,
        timestamp: new Date().toISOString(),
      });
      Alert.alert('Success', 'Scan result saved to history!');
    } catch (error) {
      Alert.alert('Error', 'Failed to save result');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.content}>
        <View style={styles.imageContainer}>
          <Image source={{ uri: imageUri }} style={styles.image} />
        </View>

        <View style={styles.resultContainer}>
          <View style={styles.severityHeader}>
            <Ionicons
              name={getSeverityIcon(analysisResult.severity)}
              size={40}
              color={getSeverityColor(analysisResult.severity)}
            />
            <Text style={[styles.severityText, { color: getSeverityColor(analysisResult.severity) }]}>
              {analysisResult.severity}
            </Text>
          </View>

          <View style={styles.confidenceContainer}>
            <Text style={styles.confidenceLabel}>Confidence:</Text>
            <Text style={styles.confidenceValue}>{analysisResult.confidence}%</Text>
          </View>

          <View style={styles.detailsContainer}>
            <Text style={styles.detailsTitle}>Analysis Details:</Text>
            <Text style={styles.detailsText}>{analysisResult.description}</Text>
          </View>

          {analysisResult.recommendations && (
            <View style={styles.recommendationsContainer}>
              <Text style={styles.recommendationsTitle}>Recommendations:</Text>
              {analysisResult.recommendations.map((rec, index) => (
                <View key={index} style={styles.recommendationItem}>
                  <Ionicons name="arrow-forward" size={16} color="#2E7D32" />
                  <Text style={styles.recommendationText}>{rec}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={handleSaveResult}
            >
              <Ionicons name="save" size={20} color="#2E7D32" />
              <Text style={styles.actionButtonText}>Save Result</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionButton, styles.primaryActionButton]}
              onPress={() => navigation.navigate('Camera')}
            >
              <Ionicons name="camera" size={20} color="#fff" />
              <Text style={[styles.actionButtonText, styles.primaryActionButtonText]}>
                Scan Another
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
  },
  imageContainer: {
    alignItems: 'center',
    padding: 20,
  },
  image: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 4,
    borderColor: '#2E7D32',
  },
  resultContainer: {
    margin: 20,
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  severityHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  severityText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 10,
  },
  confidenceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#e0e0e0',
  },
  confidenceLabel: {
    fontSize: 16,
    color: '#666',
  },
  confidenceValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  detailsContainer: {
    marginBottom: 20,
  },
  detailsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  detailsText: {
    fontSize: 16,
    color: '#666',
    lineHeight: 22,
  },
  recommendationsContainer: {
    marginBottom: 20,
  },
  recommendationsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  recommendationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  recommendationText: {
    fontSize: 16,
    color: '#666',
    marginLeft: 10,
    flex: 1,
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#2E7D32',
    backgroundColor: '#fff',
    marginHorizontal: 5,
  },
  primaryActionButton: {
    backgroundColor: '#2E7D32',
  },
  actionButtonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    color: '#2E7D32',
  },
  primaryActionButtonText: {
    color: '#fff',
  },
});
